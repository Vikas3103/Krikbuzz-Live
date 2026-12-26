
import User from "../models/User.js";
import bcrypt from "bcryptjs";

const seedAdmin = async () => {
  try {
    const email = process.env.ADMIN_EMAIL;
    const password = process.env.ADMIN_PASSWORD;
    const name = process.env.ADMIN_NAME || "Krikbuzz Admin";

    // Admin creation is optional until credentials are configured.
    if (!email || !password) {
      console.log("Admin credentials not configured.");
      return;
    }

    if (password.length < 12) {
      throw new Error(
        "ADMIN_PASSWORD must contain at least 12 characters"
      );
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingAdmin = await User.findOne({
      email: normalizedEmail
    });

    if (existingAdmin) {
      if (existingAdmin.role !== "admin") {
        console.warn(
          "Configured admin email belongs to a non-admin account."
        );
      } else {
        console.log("Admin account already exists.");
      }

      return;
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
      name,
      email: normalizedEmail,
      password: hashedPassword,
      role: "admin"
    });

    console.log("Admin account created successfully.");

  } catch (error) {
    console.error("Admin Seeder Error:", error.message);
    throw error;
  }
};

export default seedAdmin;
