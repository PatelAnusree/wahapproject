#!/usr/bin/env node
const fs = require("fs");
const path = require("path");
const readline = require("readline");
const crypto = require("crypto");

const envPath = path.join(__dirname, "../.env");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const askQuestion = (query) => new Promise((resolve) => rl.question(query, resolve));

async function main() {
  if (fs.existsSync(envPath)) {
    const overwrite = await askQuestion("⚠️  A .env file already exists. Overwrite it? (y/N): ");
    if (overwrite.toLowerCase().trim() !== "y") {
      console.log("❌ Setup cancelled.");
      rl.close();
      return;
    }
  }

  console.log("\n📋 Starting WAHAP project setup...\n");

  const mongodbUri = await askQuestion("📦 Enter your MONGODB_URI connection string:\n> ");
  if (!mongodbUri.trim()) {
    console.log("❌ MONGODB_URI is required!");
    rl.close();
    process.exit(1);
  }

  console.log("\n📧 Configuring SMTP Email Settings (Press Enter to skip and use default console mode)...\n");

  const smtpHost = await askQuestion("📋 SMTP Host (e.g., smtp.gmail.com):\n> ");
  let smtpPort = "";
  let smtpUser = "";
  let smtpPass = "";

  if (smtpHost.trim()) {
    smtpPort = await askQuestion("📋 SMTP Port (default: 587):\n> ");
    if (!smtpPort.trim()) smtpPort = "587";
    
    smtpUser = await askQuestion("📋 SMTP User/Email (e.g., yourname@gmail.com):\n> ");
    smtpPass = await askQuestion("📋 SMTP Password (or App Password):\n> ");
  }

  let envContent = `# Created by setup.js
# ⚠️ NEVER commit this file to git (it contains sensitive credentials)
MONGODB_URI=${mongodbUri.trim()}
PORT=5000
NODE_ENV=production
FRONTEND_URL=http://localhost:3000
JWT_SECRET=${crypto.randomBytes(48).toString("hex")}
`;

  if (smtpHost.trim()) {
    envContent += `
# SMTP Configuration
SMTP_HOST=${smtpHost.trim()}
SMTP_PORT=${smtpPort.trim()}
SMTP_USER=${smtpUser.trim()}
SMTP_PASS=${smtpPass.trim()}
`;
  }

  fs.writeFileSync(envPath, envContent);
  console.log("\n✅ .env file created successfully!");
  console.log("✅ A random JWT_SECRET was generated for you.");
  console.log("👉 New database? Add ADMIN_EMAIL and ADMIN_PASSWORD (12+ characters) to .env before the first start.");
  console.log("✅ You can now start the server with: npm start\n");
  rl.close();
}

main().catch(err => {
  console.error("Setup error:", err);
  rl.close();
  process.exit(1);
});
