import { broadcastBall, broadcastMatchEvent } from "../sockets/matchSocket.js";
import Match from "../models/Match.js";
import Ball from "../models/Ball.js";
import { recordDelivery } from "./scoreEngine.js";
import { generateBallCommentary } from "./ai.service.js";

let simulatorInterval = null;
let isProcessing = false;

const TEAM_LINEUPS = {
  India: {
    batters: [
      "Rohit Sharma",
      "Yashasvi Jaiswal",
      "Virat Kohli",
      "Suryakumar Yadav",
      "Rishabh Pant",
      "Hardik Pandya",
      "Ravindra Jadeja",
      "Axar Patel",
      "Kuldeep Yadav",
      "Jasprit Bumrah",
      "Arshdeep Singh"
    ],
    bowlers: [
      "Jasprit Bumrah",
      "Arshdeep Singh",
      "Hardik Pandya",
      "Kuldeep Yadav",
      "Axar Patel",
      "Ravindra Jadeja"
    ]
  },
  Australia: {
    batters: [
      "Travis Head",
      "Mitchell Marsh",
      "Steve Smith",
      "Glenn Maxwell",
      "Marcus Stoinis",
      "Tim David",
      "Matthew Wade",
      "Pat Cummins",
      "Mitchell Starc",
      "Adam Zampa",
      "Josh Hazlewood"
    ],
    bowlers: [
      "Mitchell Starc",
      "Josh Hazlewood",
      "Pat Cummins",
      "Adam Zampa",
      "Glenn Maxwell",
      "Marcus Stoinis"
    ]
  }
};

const pickPlayersForDelivery = (match) => {
  const currentInnings = match.innings[match.currentInnings - 1];
  const battingTeam = currentInnings?.battingTeam || match.teamA;
  const bowlingTeam = currentInnings?.bowlingTeam || match.teamB;

  const batters =
    TEAM_LINEUPS[battingTeam]?.batters || [
      `${battingTeam} Opener`,
      `${battingTeam} No.3`,
      `${battingTeam} No.4`
    ];
  const bowlers =
    TEAM_LINEUPS[bowlingTeam]?.bowlers || [
      `${bowlingTeam} Pacer`,
      `${bowlingTeam} Spinner`
    ];

  const wickets = Number(currentInnings?.wickets || 0);
  const legalBalls = Number(currentInnings?.legalBalls || 0);
  const overIndex = Math.floor(legalBalls / 6);

  const strikerIdx = Math.min(wickets + (legalBalls % 2), batters.length - 1);
  const batsman = batters[strikerIdx];
  const bowler = bowlers[overIndex % bowlers.length];

  return { batsman, bowler };
};

// Generate weighted cricket outcomes
export const generateDelivery = (match = null) => {
  const { batsman, bowler } = match
    ? pickPlayersForDelivery(match)
    : { batsman: "Rohit Sharma", bowler: "Mitchell Starc" };

  const random = Math.random();

  if (random < 0.04) {
    return {
      batsman,
      bowler,
      runs: 0,
      extras: 1,
      extraType: "wide",
      isWicket: false,
      dismissalType: null,
      commentary: `${bowler} bowls wide down leg to ${batsman}. One extra.`
    };
  }

  if (random < 0.06) {
    return {
      batsman,
      bowler,
      runs: 0,
      extras: 1,
      extraType: "no-ball",
      isWicket: false,
      dismissalType: null,
      commentary: `No ball by ${bowler}! Free hit coming up for ${batsman}.`
    };
  }

  if (random < 0.07) {
    return {
      batsman,
      bowler,
      runs: 0,
      extras: 1,
      extraType: "bye",
      isWicket: false,
      dismissalType: null,
      commentary: `${batsman} misses, keeper fumbles — 1 bye taken.`
    };
  }

  if (random < 0.08) {
    return {
      batsman,
      bowler,
      runs: 0,
      extras: 1,
      extraType: "leg-bye",
      isWicket: false,
      dismissalType: null,
      commentary: `Off the pad of ${batsman}, they sneak a leg bye.`
    };
  }

  const outcome = Math.random();
  let runs = 0;

  if (outcome < 0.30) runs = 0;
  else if (outcome < 0.65) runs = 1;
  else if (outcome < 0.75) runs = 2;
  else if (outcome < 0.77) runs = 3;
  else if (outcome < 0.92) runs = 4;
  else runs = 6;

  const isWicket = Math.random() < 0.06 && runs === 0;
  const dismissals = ["bowled", "caught", "lbw"];
  const dismissalType = isWicket
    ? dismissals[Math.floor(Math.random() * dismissals.length)]
    : null;

  const commentary = isWicket
    ? `OUT! ${bowler} gets ${batsman} (${dismissalType})!`
    : runs === 6
      ? `SIX! ${batsman} launches ${bowler} into the stands!`
      : runs === 4
        ? `FOUR! Crisp boundary by ${batsman} off ${bowler}!`
        : runs === 0
          ? `Dot ball! Tight line from ${bowler} to ${batsman}.`
          : `${batsman} pushes ${bowler} for ${runs} run${runs === 1 ? "" : "s"}.`;

  return {
    batsman,
    bowler,
    runs: isWicket ? 0 : runs,
    extras: 0,
    extraType: "none",
    isWicket,
    dismissalType,
    commentary
  };
};

// Ensure the always-live demo match exists
export const ensureDemoMatch = async () => {
  let match = await Match.findOne({ isDemo: true });
  if (match) {
    // Repair any malformed innings entry from earlier runs
    const validInnings = (match.innings || []).filter(
      (i) => i && i.battingTeam && i.bowlingTeam
    );
    if (validInnings.length !== (match.innings || []).length) {
      match.innings = validInnings;
      if (match.currentInnings > match.innings.length) {
        match.currentInnings = Math.max(1, match.innings.length);
      }
      await match.save();
    }

    const idx = (match.currentInnings || 1) - 1;
    const inn = match.innings?.[idx];
    if (inn && inn.startSeq == null) {
      const firstBall = await Ball.findOne({
        matchId: match._id,
        innings: match.currentInnings,
        over: 1,
        deliveryNumber: 1
      })
        .sort({ seq: -1 })
        .lean();
      inn.startSeq = firstBall ? firstBall.seq : Number(match.nextSeq || 1);
      await match.save();
    }
    return match;
  }

  match = await Match.create({
    name: "India vs Australia",
    teamA: "India",
    teamB: "Australia",
    venue: "Melbourne Cricket Ground",
    status: "live",
    currentInnings: 1,
    totalOvers: 20,
    nextSeq: 1,
    isDemo: true,
    innings: [
      {
        battingTeam: "India",
        bowlingTeam: "Australia",
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        runRate: 0,
        isCompleted: false
      }
    ]
  });

  console.log("Demo match auto-created.");
  return match;
};

// Prepare the next innings when one finishes
export const prepareNextInnings = async (match) => {
  const currentIndex = match.currentInnings - 1;
  const current = match.innings[currentIndex];

  if (!current || !current.isCompleted) {
    return;
  }

  if (match.currentInnings === 1) {
    match.currentInnings = 2;

    const secondInnings = {
      battingTeam: match.teamB || "Australia",
      bowlingTeam: match.teamA || "India",
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      runRate: 0,
      isCompleted: false,
      startSeq: match.nextSeq
    };

    const firstInnings = match.innings[0]?.toObject
      ? match.innings[0].toObject()
      : match.innings[0];
    match.innings = [firstInnings, secondInnings];
    match.markModified("innings");

    console.log("Demo match: Second innings started.");
  } else {
    match.currentInnings = 1;

    match.innings = [
      {
        battingTeam: match.teamA,
        bowlingTeam: match.teamB,
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        runRate: 0,
        isCompleted: false,
        startSeq: match.nextSeq
      }
    ];

    console.log("Demo match: New demo cycle started.");
  }

  match.status = "live";
  await match.save();
};

// Non-blocking AI commentary enrichment after ball is broadcast
const enrichCommentaryAsync = (matchIdStr, ball) => {
  generateBallCommentary(ball)
    .then(async (aiLine) => {
      if (!aiLine) return;
      await Ball.updateOne({ _id: ball._id }, { $set: { commentary: aiLine } });
      broadcastMatchEvent(matchIdStr, {
        type: "commentary",
        seq: ball.seq,
        ballId: ball._id.toString(),
        commentary: aiLine
      });
    })
    .catch(() => {
      // Never block or crash live feed on AI failure
    });
};

// Simulate and broadcast one ball for a specific match
export const simulateBallForMatch = async (match, customDelivery = null) => {
  await prepareNextInnings(match);

  const delivery = customDelivery || generateDelivery(match);
  const result = await recordDelivery(match._id, delivery);
  const matchIdStr = match._id.toString();

  // M3/M6(a): Broadcast immediately without waiting for AI
  broadcastBall(matchIdStr, result.ball);

  // M6(a): Generate 1-line AI commentary asynchronously from ball data only
  enrichCommentaryAsync(matchIdStr, result.ball);

  return result;
};

// Generate one ball in the demo loop
const simulateOneBall = async () => {
  if (isProcessing) return;
  isProcessing = true;

  try {
    const match = await ensureDemoMatch();

    if (match.status !== "live") {
      return;
    }

    const result = await simulateBallForMatch(match);

    console.log(
      `Ball #${result.ball.seq} | ` +
        `Score: ${result.score.runs}/${result.score.wickets} | ` +
        `Overs: ${result.score.overs} | ` +
        `Run Rate: ${result.score.runRate}`
    );
  } catch (error) {
    console.error("Simulator Error:", error.message);
  } finally {
    isProcessing = false;
  }
};

// Start simulator (one ball every 2.8 seconds, never stalling)
export const startDemoSimulator = () => {
  if (simulatorInterval) {
    console.log("Demo simulator is already running.");
    return;
  }

  console.log("Krikbuzz Live simulator started (every 2.8s).");

  // Fire first ball quickly, then every 2.8 seconds
  simulateOneBall();
  simulatorInterval = setInterval(() => {
    simulateOneBall();
  }, 2800);
};

// Stop simulator
export const stopDemoSimulator = () => {
  if (simulatorInterval) {
    clearInterval(simulatorInterval);
    simulatorInterval = null;
    console.log("Demo simulator stopped.");
  }
};
