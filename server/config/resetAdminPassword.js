/**
 * Changes the password of one existing admin account.
 *
 *   npm run admin:reset-password
 *
 * The password is typed at a hidden prompt. It is never printed, never taken from the
 * command line (where it would stay in shell history), and stored only as a bcrypt hash.
 */

const readline = require("readline");
const { Writable } = require("stream");
const mongoose = require("mongoose");
const { adminPasswordProblem, findAdmin, resetAdminPassword } = require("../services/adminAccounts");

/** Ask one question. With `hidden`, what is typed is not shown. */
const ask = (input, output, question, { hidden = false } = {}) =>
  new Promise((resolve, reject) => {
    const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
    output.write(question);
    const rl = readline.createInterface({ input, output: hidden ? silent : output, terminal: true, historySize: 0 });
    let answered = false;
    rl.on("line", (answer) => {
      answered = true;
      rl.close();
      if (hidden) output.write("\n");
      resolve(answer);
    });
    rl.on("close", () => {
      if (!answered) reject(new Error("Cancelled. Nothing was changed."));
    });
  });

/** Runs against the current mongoose connection. */
const runReset = async (input, output) => {
  const { host, name } = mongoose.connection;
  output.write(`Database: ${name} on ${host}\n`);

  const email = await ask(input, output, "Admin email: ");
  const admin = await findAdmin(email);
  if (!admin) throw new Error("No admin account has that email. Nothing was changed.");

  const password = await ask(input, output, "New password (hidden, at least 12 characters): ", { hidden: true });
  const problem = adminPasswordProblem(password);
  if (problem) throw new Error(`${problem} Nothing was changed.`);

  const repeated = await ask(input, output, "Repeat new password (hidden): ", { hidden: true });
  if (repeated !== password) throw new Error("The passwords do not match. Nothing was changed.");

  const confirmed = await ask(input, output, `Change the password for ${admin.email}? Type yes to continue: `);
  if (confirmed.trim().toLowerCase() !== "yes") throw new Error("Cancelled. Nothing was changed.");

  await resetAdminPassword(admin.email, password);
  output.write("✅ Password changed. This admin has been signed out on all devices.\n");
};

const main = async () => {
  require("dotenv").config({ path: require("path").join(__dirname, "../../.env"), quiet: true });
  try {
    if (!process.stdin.isTTY) throw new Error("Run this in an interactive terminal, so the password can be hidden.");
    if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI not set. Check your root .env file.");
    await mongoose.connect(process.env.MONGODB_URI);
    await runReset(process.stdin, process.stdout);
  } catch (error) {
    console.error(`❌ ${error.message}`);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

if (require.main === module) main();

module.exports = { runReset };
