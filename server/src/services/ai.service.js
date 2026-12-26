import { GoogleGenAI } from "@google/genai";

const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

let cachedClient = null;
const getClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "your_gemini_api_key" || apiKey.length < 20) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({ apiKey });
  }
  return cachedClient;
};

const withTimeout = (promise, ms = 6000) =>
  Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error("AI request timed out")), ms)
    )
  ]);

const formatOvers = (legalBalls = 0) =>
  `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;

// Compute exact match statistics from stored Match and Ball documents
export const buildMatchFactSheet = (match, balls = []) => {
  const battingStats = new Map();
  const bowlingStats = new Map();
  let totalExtras = 0;

  for (const ball of balls) {
    const batsman = ball.batsman || "Batter";
    const bowler = ball.bowler || "Bowler";
    const runs = Number(ball.runs || 0);
    const extras = Number(ball.extras || 0);
    const totalRuns = Number(ball.totalRuns ?? runs + extras);
    const isLegal = ball.isLegal !== false;

    totalExtras += extras;

    if (!battingStats.has(batsman)) {
      battingStats.set(batsman, {
        name: batsman,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        out: false,
        dismissalType: null
      });
    }
    const bat = battingStats.get(batsman);
    bat.runs += runs;
    if (ball.extraType !== "wide") {
      bat.balls += 1;
    }
    if (runs === 4 && isLegal) bat.fours += 1;
    if (runs === 6 && isLegal) bat.sixes += 1;
    if (ball.isWicket) {
      bat.out = true;
      bat.dismissalType = ball.dismissalType || "out";
    }

    if (!bowlingStats.has(bowler)) {
      bowlingStats.set(bowler, {
        name: bowler,
        runsConceded: 0,
        wickets: 0,
        legalBalls: 0
      });
    }
    const bowl = bowlingStats.get(bowler);
    // Byes/leg-byes don't count against bowler's runs conceded
    if (!["bye", "leg-bye"].includes(ball.extraType)) {
      bowl.runsConceded += totalRuns;
    }
    if (isLegal) {
      bowl.legalBalls += 1;
    }
    if (ball.isWicket) {
      bowl.wickets += 1;
    }
  }

  const batters = Array.from(battingStats.values())
    .map((b) => ({
      ...b,
      strikeRate: b.balls > 0 ? Number(((b.runs / b.balls) * 100).toFixed(1)) : 0
    }))
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls);

  const bowlers = Array.from(bowlingStats.values())
    .map((b) => ({
      ...b,
      overs: formatOvers(b.legalBalls),
      economy:
        b.legalBalls > 0
          ? Number((b.runsConceded / (b.legalBalls / 6)).toFixed(2))
          : 0
    }))
    .sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded);

  const inningsSummaries = (match.innings || []).map((inn, idx) => ({
    inningsNumber: idx + 1,
    battingTeam: inn.battingTeam,
    bowlingTeam: inn.bowlingTeam,
    runs: inn.runs,
    wickets: inn.wickets,
    overs: formatOvers(inn.legalBalls),
    legalBalls: inn.legalBalls,
    runRate: inn.runRate,
    isCompleted: inn.isCompleted
  }));

  const currentInnings = inningsSummaries[match.currentInnings - 1] || null;
  const lastBall = balls.length > 0 ? balls[balls.length - 1] : null;

  return {
    matchName: match.name,
    teamA: match.teamA,
    teamB: match.teamB,
    venue: match.venue,
    status: match.status,
    totalOvers: match.totalOvers,
    currentInningsNumber: match.currentInnings,
    currentInnings,
    innings: inningsSummaries,
    totalBallsRecorded: balls.length,
    totalExtras,
    topScorer: batters[0] || null,
    batters,
    topBowler: bowlers[0] || null,
    bowlers,
    lastBall: lastBall
      ? {
          seq: lastBall.seq,
          over: lastBall.over,
          deliveryNumber: lastBall.deliveryNumber,
          batsman: lastBall.batsman,
          bowler: lastBall.bowler,
          runs: lastBall.runs,
          totalRuns: lastBall.totalRuns,
          extraType: lastBall.extraType,
          isWicket: lastBall.isWicket,
          commentary: lastBall.commentary
        }
      : null
  };
};

// M6(a): One line of AI commentary from ball data ONLY
export const generateBallCommentary = async (ball) => {
  const client = getClient();
  if (!client) {
    return null;
  }

  const ballData = {
    over: ball.over,
    deliveryNumber: ball.deliveryNumber,
    batsman: ball.batsman,
    bowler: ball.bowler,
    runs: ball.runs,
    extras: ball.extras,
    extraType: ball.extraType,
    totalRuns: ball.totalRuns,
    isLegal: ball.isLegal,
    isWicket: ball.isWicket,
    dismissalType: ball.dismissalType
  };

  try {
    const response = await withTimeout(
      client.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Generate exactly ONE crisp, exciting line of live cricket commentary (max 20 words) from this ball data only:\n${JSON.stringify(ballData)}`,
        config: {
          systemInstruction:
            "You are a live cricket commentator. Use ONLY the provided ball data. Do not invent match scores, overs totals, or unprovided facts. Output a single line with no quotes or markdown."
        }
      }),
      4000
    );

    const text = response?.text?.trim();
    if (text) {
      return text.split("\n")[0].replace(/^["']|["']$/g, "").slice(0, 220);
    }
  } catch {
    // Non-blocking: fall back silently to baseline commentary
  }

  return null;
};

// Local fast abuse/profanity patterns for guaranteed moderation
const ABUSIVE_PATTERNS = [
  /\b(fuck|shit|bitch|asshole|bastard|dick|cunt|whore|slut|retard|faggot|nigger|chutiya|madarchod|behenchod|bhosdike|randi|harami|kutta|kamina)\b/i,
  /\b(kill\s+yourself|kys|go\s+die|i\s+will\s+kill|death\s+threat|hate\s+you\s+all)\b/i,
  /\b(idiot|moron|stupid\s+loser|dumbass|scumbag|trash\s+human)\b/i
];

// M5: AI chat moderation — returns { allowed: boolean, reason?: string }
export const moderateChatMessage = async (text) => {
  const cleaned = String(text || "").trim();
  if (!cleaned) {
    return { allowed: false, reason: "Message cannot be empty." };
  }

  for (const pattern of ABUSIVE_PATTERNS) {
    if (pattern.test(cleaned)) {
      return {
        allowed: false,
        reason: "Message blocked by moderation: abusive or offensive language is not allowed."
      };
    }
  }

  const client = getClient();
  if (!client) {
    return { allowed: true };
  }

  try {
    const response = await withTimeout(
      client.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Classify this fan chat message for a live cricket match. Reply with ONLY "ALLOW" or "BLOCK: <short reason>".\nMessage: ${JSON.stringify(cleaned)}`,
        config: {
          systemInstruction:
            "You are a strict chat moderator for a sports fan chat. Block hate speech, slurs, profanity, harassment, threats, sexual content, or personal attacks. Allow normal cricket banter, cheering, and match discussion."
        }
      }),
      3500
    );

    const verdict = response?.text?.trim() || "";
    if (/^BLOCK/i.test(verdict)) {
      const reason = verdict.replace(/^BLOCK\s*:?\s*/i, "").trim();
      return {
        allowed: false,
        reason: reason || "Message blocked by AI moderation."
      };
    }
  } catch {
    // If Gemini is unavailable, local pattern check already ran
  }

  return { allowed: true };
};

// Deterministic fallback for Ask the Match when Gemini is unavailable
const fallbackAskMatch = (facts, question) => {
  const q = question.toLowerCase();

  if (facts.totalBallsRecorded === 0) {
    return "No deliveries have been bowled in this match yet, so player and scoring stats are not available yet.";
  }

  if (q.includes("top scorer") || q.includes("highest scorer") || q.includes("most runs") || q.includes("leading run")) {
    if (!facts.topScorer) {
      return "No batting data is available yet.";
    }
    const b = facts.topScorer;
    return `${b.name} is the top scorer with ${b.runs} runs off ${b.balls} balls (${b.fours} fours, ${b.sixes} sixes, SR ${b.strikeRate}).`;
  }

  if (q.includes("wicket") && (q.includes("most") || q.includes("top") || q.includes("best") || q.includes("leading"))) {
    if (!facts.topBowler) {
      return "No bowling data is available yet.";
    }
    const bw = facts.topBowler;
    return `${bw.name} leads the bowling with ${bw.wickets} wicket${bw.wickets === 1 ? "" : "s"} for ${bw.runsConceded} runs in ${bw.overs} overs (Econ ${bw.economy}).`;
  }

  if (q.includes("score") || q.includes("runs") || q.includes("overs") || q.includes("status")) {
    const ci = facts.currentInnings;
    if (!ci) return "Current innings data is not available.";
    return `${ci.battingTeam} are ${ci.runs}/${ci.wickets} in ${ci.overs} overs (Run Rate: ${ci.runRate}) against ${ci.bowlingTeam}.`;
  }

  if (q.includes("run rate")) {
    const ci = facts.currentInnings;
    return ci
      ? `The current run rate for ${ci.battingTeam} is ${ci.runRate} runs per over.`
      : "Run rate data is not available.";
  }

  if (q.includes("extra")) {
    return `There have been ${facts.totalExtras} extra runs conceded so far in the recorded deliveries.`;
  }

  if (q.includes("venue") || q.includes("where") || q.includes("stadium")) {
    return `This match (${facts.matchName}) is being played at ${facts.venue}.`;
  }

  if (q.includes("last ball") || q.includes("previous ball")) {
    const lb = facts.lastBall;
    return lb
      ? `Ball #${lb.seq} (${lb.over}.${lb.deliveryNumber}): ${lb.bowler} to ${lb.batsman} — ${lb.totalRuns} run(s). ${lb.commentary}`
      : "No balls have been bowled yet.";
  }

  return "I can only answer questions using the recorded match data (scores, overs, run rate, top batters, bowlers, extras, and recent deliveries). I don't have enough data in the match records to answer that.";
};

// M6(b): Ask the Match — grounded strictly in stored Match + Ball data
export const askMatchQuestion = async (match, balls, question) => {
  const facts = buildMatchFactSheet(match, balls);
  const client = getClient();

  if (!client) {
    return fallbackAskMatch(facts, question);
  }

  try {
    const response = await withTimeout(
      client.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Match Data (ONLY source of truth):\n${JSON.stringify(facts)}\n\nFan Question: ${question}`,
        config: {
          systemInstruction:
            "You are Krikbuzz Live's match data assistant. Answer the fan's question using ONLY the provided Match Data JSON. " +
            "Never invent, estimate, or extrapolate any number, player, or event not explicitly present in the JSON. " +
            "If the Match Data does not contain the information needed to answer the question (for example: weather, toss, player biographies, future outcomes, or unrecorded stats), " +
            "politely refuse and state clearly that the stored match data does not contain that information. Keep answers concise (1-3 sentences)."
        }
      }),
      6000
    );

    const text = response?.text?.trim();
    if (text) {
      return text;
    }
  } catch {
    // Fallback to deterministic grounded answer
  }

  return fallbackAskMatch(facts, question);
};

// G2: AI Innings Summary with 3 highlights when an innings ends
export const generateInningsSummary = async (match, inningsNumber, balls) => {
  const inningsBalls = balls.filter(
    (b) => Number(b.innings) === Number(inningsNumber)
  );
  const facts = buildMatchFactSheet(match, inningsBalls);
  const inn = facts.innings.find((i) => i.inningsNumber === inningsNumber);

  const fallbackHighlights = [
    inn
      ? `${inn.battingTeam} finished on ${inn.runs}/${inn.wickets} in ${inn.overs} overs (RR ${inn.runRate}).`
      : `Innings ${inningsNumber} concluded.`,
    facts.topScorer
      ? `Top batter: ${facts.topScorer.name} with ${facts.topScorer.runs} off ${facts.topScorer.balls} balls.`
      : "No batting highlights recorded.",
    facts.topBowler
      ? `Top bowler: ${facts.topBowler.name} with ${facts.topBowler.wickets}/${facts.topBowler.runsConceded} in ${facts.topBowler.overs} overs.`
      : "No bowling highlights recorded."
  ];

  const fallbackSummary = {
    summary: fallbackHighlights[0],
    highlights: fallbackHighlights
  };

  const client = getClient();
  if (!client) {
    return fallbackSummary;
  }

  try {
    const response = await withTimeout(
      client.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Summarize Innings ${inningsNumber} from this exact match data and return JSON with keys "summary" (1 sentence) and "highlights" (array of exactly 3 short bullet strings):\n${JSON.stringify({
          innings: inn,
          topBatters: facts.batters.slice(0, 3),
          topBowlers: facts.bowlers.slice(0, 3),
          totalExtras: facts.totalExtras
        })}`,
        config: {
          systemInstruction:
            "You are a cricket analyst. Use ONLY the provided data. Never invent numbers. Output valid JSON only: {\"summary\": \"...\", \"highlights\": [\"...\", \"...\", \"...\"]}."
        }
      }),
      6000
    );

    const raw = response?.text?.trim() || "";
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      if (
        typeof parsed.summary === "string" &&
        Array.isArray(parsed.highlights) &&
        parsed.highlights.length >= 1
      ) {
        return {
          summary: parsed.summary,
          highlights: parsed.highlights.slice(0, 3).map(String)
        };
      }
    }
  } catch {
    // Fallback to deterministic summary
  }

  return fallbackSummary;
};
