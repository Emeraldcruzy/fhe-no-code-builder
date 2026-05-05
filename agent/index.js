import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import dotenv from "dotenv";
import Anthropic from "@anthropic-ai/sdk";
import { x402Middleware } from "./x402-middleware.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const skillsDir = path.join(rootDir, "skills");
const outputDir = path.join(rootDir, "build-output");
const generatedContractPath = path.join(rootDir, "contracts", "GeneratedDapp.sol");
const generatedDeployPath = path.join(rootDir, "scripts", "deploy-generated.js");

const SKILLS = [
  { id: "01", slug: "blind-auction", file: "01-blind-auction.md", contract: "ConfidentialBlindAuction", args: ["86400"] },
  { id: "02", slug: "private-payroll", file: "02-private-payroll.md", contract: "ConfidentialPayroll", args: [] },
  { id: "03", slug: "confidential-voting", file: "03-confidential-voting.md", contract: "ConfidentialVoting", args: ["3600", "10"] },
  { id: "04", slug: "private-lending", file: "04-private-lending.md", contract: "PrivateLendingVault", args: ["7500"] },
  { id: "05", slug: "rwa-intelligence", file: "05-rwa-intelligence.md", contract: "RwaIntelligenceHub", args: [] }
];

const keywordMap = [
  [/auction|bid|sealed/i, "blind-auction"],
  [/payroll|salary|salaries|compensation|employee|hr/i, "private-payroll"],
  [/vot|ballot|dao|governance|poll|referendum/i, "confidential-voting"],
  [/lend|loan|borrow|collateral|ltv|liquidat|credit/i, "private-lending"],
  [/rwa|real world asset|intelligence|signal|sentiment|research|alpha/i, "rwa-intelligence"]
];

const statuses = new Map();
const previews = new Map();

function findSkillBySlug(slug) {
  return SKILLS.find((skill) => skill.slug === slug) || SKILLS[1];
}

function regexClassify(prompt) {
  for (const [pattern, slug] of keywordMap) {
    if (pattern.test(prompt)) return findSkillBySlug(slug);
  }
  return findSkillBySlug("private-payroll");
}

async function classifyPrompt(prompt) {
  if (!process.env.CLAUDE_API_KEY) return regexClassify(prompt);

  const anthropic = new Anthropic({ apiKey: process.env.CLAUDE_API_KEY });
  const message = await anthropic.messages.create({
    model: process.env.CLAUDE_MODEL || "claude-3-5-sonnet-latest",
    max_tokens: 60,
    temperature: 0,
    system: "Return only one slug: blind-auction, private-payroll, confidential-voting, private-lending, rwa-intelligence.",
    messages: [{ role: "user", content: `MATCH to skills/01-05: blind-auction|payroll|voting|lending|rwa-intel\nPrompt: ${prompt}` }]
  });

  const text = message.content.map((part) => part.text || "").join(" ").toLowerCase();
  if (text.includes("auction")) return findSkillBySlug("blind-auction");
  if (text.includes("payroll")) return findSkillBySlug("private-payroll");
  if (text.includes("voting")) return findSkillBySlug("confidential-voting");
  if (text.includes("lending")) return findSkillBySlug("private-lending");
  if (text.includes("rwa")) return findSkillBySlug("rwa-intelligence");
  return regexClassify(prompt);
}

function extractBlock(markdown, langOrHeading) {
  const langPattern = new RegExp("```" + langOrHeading + "\\n([\\s\\S]*?)```", "i");
  const langMatch = markdown.match(langPattern);
  if (langMatch) return langMatch[1].trim();
  return "";
}

async function loadSkill(skill) {
  const [core, selected] = await Promise.all([
    fs.readFile(path.join(rootDir, "SKILL.md"), "utf8"),
    fs.readFile(path.join(skillsDir, skill.file), "utf8")
  ]);
  const contract = extractBlock(selected, "solidity");
  const frontend = extractBlock(selected, "html");
  const test = extractBlock(selected, "javascript");
  return { core, selected, contract, frontend, test };
}

function renderDeployScript(skill) {
  const args = skill.args.join(", ");
  return `import { ethers } from "hardhat";

async function main() {
  const Factory = await ethers.getContractFactory("${skill.contract}");
  const contract = await Factory.deploy(${args});
  await contract.waitForDeployment();
  const address = await contract.getAddress();
  console.log(JSON.stringify({ address, contract: "${skill.contract}" }));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
`;
}

async function runCommand(command, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env: process.env });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (data) => {
      stdout += data.toString();
    });
    child.stderr.on("data", (data) => {
      stderr += data.toString();
    });
    child.on("close", (code) => {
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(`${command} ${args.join(" ")} failed\n${stdout}\n${stderr}`));
    });
  });
}

async function cleanupOldDapps(root) {
  const max = Number(process.env.MAX_DAPPS || 1000);
  const entries = await fs.readdir(root, { withFileTypes: true }).catch(() => []);
  const dirs = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const fullPath = path.join(root, entry.name);
    const stat = await fs.stat(fullPath);
    dirs.push({ fullPath, mtimeMs: stat.mtimeMs });
  }
  dirs.sort((a, b) => b.mtimeMs - a.mtimeMs);
  await Promise.all(dirs.slice(max).map((dir) => fs.rm(dir.fullPath, { recursive: true, force: true })));
}

async function publishSite(contractAddress, html) {
  const dappsRoot = process.env.DAPPS_ROOT || "/var/www/html/dapps";
  const siteDir = path.join(dappsRoot, contractAddress);
  await fs.mkdir(siteDir, { recursive: true });
  await fs.writeFile(path.join(siteDir, "index.html"), html.replaceAll("__CONTRACT_ADDRESS__", contractAddress));
  await cleanupOldDapps(dappsRoot);
  return `${process.env.PUBLIC_BASE_URL}/dapps/${contractAddress}`;
}

async function buildDapp(prompt) {
  const buildId = crypto.randomBytes(6).toString("hex");
  statuses.set(buildId, { step: "classifying", message: "Classifying natural language prompt" });

  const skill = await classifyPrompt(prompt);
  statuses.set(buildId, { step: "loading-skill", message: `Matched ${skill.file}` });

  const loaded = await loadSkill(skill);
  const buildPath = path.join(outputDir, buildId);
  await fs.mkdir(buildPath, { recursive: true });

  let finalHtml = loaded.frontend.replaceAll("__CONTRACT_ADDRESS__", "0xPREVIEW_CONTRACT_ADDRESS");
  const previewHtml = finalHtml
    .replace("</body>", `<script>window.FHE_BUILDER_PREVIEW=${JSON.stringify({ buildId, skill: skill.slug, contractDeployEnabled: process.env.ENABLE_CONTRACT_DEPLOY === "true", siteDeployEnabled: process.env.ENABLE_SITE_DEPLOY === "true" })};</script></body>`);

  await fs.writeFile(path.join(buildPath, "index.html"), previewHtml);
  await fs.writeFile(path.join(buildPath, "contract.sol"), loaded.contract);
  await fs.writeFile(path.join(buildPath, "skill.md"), loaded.selected);

  let liveUrl = `${process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 8787}`}/preview/${buildId}`;
  let contractAddress = "0xPREVIEW_CONTRACT_ADDRESS";

  if (process.env.ENABLE_CONTRACT_DEPLOY === "true" || process.env.ENABLE_SITE_DEPLOY === "true") {
    statuses.set(buildId, { step: "compiling", message: "Writing generated contract and compiling" });
    await fs.writeFile(generatedContractPath, loaded.contract);
    await fs.writeFile(generatedDeployPath, renderDeployScript(skill));
    await runCommand("npx", ["hardhat", "compile"], rootDir);

    statuses.set(buildId, { step: "deploying", message: "Deploying to Sepolia" });
    const deployed = await runCommand("npx", ["hardhat", "run", "scripts/deploy-generated.js", "--network", "sepolia"], rootDir);
    const jsonLine = deployed.stdout.split("\n").find((line) => line.trim().startsWith("{"));
    const parsed = JSON.parse(jsonLine);
    contractAddress = parsed.address;
    finalHtml = loaded.frontend.replaceAll("__CONTRACT_ADDRESS__", contractAddress);
    const contractPreviewHtml = finalHtml
      .replace("</body>", `<script>window.FHE_BUILDER_PREVIEW=${JSON.stringify({ buildId, skill: skill.slug, contractDeployEnabled: true, siteDeployEnabled: process.env.ENABLE_SITE_DEPLOY === "true" })};</script></body>`);
    await fs.writeFile(path.join(buildPath, "index.html"), contractPreviewHtml);
    previews.set(buildId, contractPreviewHtml);

    if (process.env.ENABLE_SITE_DEPLOY === "true") {
      statuses.set(buildId, { step: "publishing", message: "Publishing static frontend behind nginx" });
      liveUrl = await publishSite(contractAddress, loaded.frontend);
    }
  }

  const result = {
    buildId,
    prompt,
    skill: skill.slug,
    skillFile: `skills/${skill.file}`,
    contractName: skill.contract,
    contractAddress,
    liveUrl,
    contractDeployEnabled: process.env.ENABLE_CONTRACT_DEPLOY === "true" || process.env.ENABLE_SITE_DEPLOY === "true",
    siteDeployEnabled: process.env.ENABLE_SITE_DEPLOY === "true",
    deploymentEnabled: process.env.ENABLE_SITE_DEPLOY === "true",
    outputDir: buildPath,
    contract: loaded.contract,
    frontend: finalHtml,
    zamaDocs: [
      "https://docs.zama.org/protocol/solidity-guides",
      "https://docs.zama.org/protocol/relayer-sdk-guides/"
    ]
  };

  if (!previews.has(buildId)) previews.set(buildId, previewHtml);
  statuses.set(buildId, { step: "complete", message: `Build complete: ${liveUrl}`, result });
  return result;
}

async function startServer() {
  await fs.mkdir(outputDir, { recursive: true });
  const app = express();
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors());
  app.use(express.json({ limit: "1mb" }));
  app.use(morgan("tiny"));

  app.get("/health", (req, res) => res.json({ ok: true }));
  app.get("/skills", (req, res) => res.json({ skills: SKILLS }));

  app.post("/build", x402Middleware(), async (req, res) => {
    try {
      const prompt = String(req.body?.prompt || "").trim();
      if (!prompt) return res.status(400).json({ error: "PROMPT_REQUIRED" });
      const result = await buildDapp(prompt);
      return res.json(result);
    } catch (error) {
      return res.status(500).json({ error: "BUILD_FAILED", detail: error.message });
    }
  });

  app.get("/status/:buildId", (req, res) => {
    res.json(statuses.get(req.params.buildId) || { step: "unknown" });
  });

  app.get("/preview/:buildId", (req, res) => {
    const html = previews.get(req.params.buildId);
    if (!html) return res.status(404).send("Preview not found");
    res.type("html").send(html);
  });

  const distDir = path.join(rootDir, "dist");
  app.use(express.static(distDir));
  app.get("*", async (req, res, next) => {
    try {
      await fs.access(path.join(distDir, "index.html"));
      res.sendFile(path.join(distDir, "index.html"));
    } catch {
      next();
    }
  });

  const port = Number(process.env.PORT || 8787);
  app.listen(port, () => {
    console.log(`FHE No-Code Builder agent listening on ${port}`);
  });
}

if (process.argv[2]) {
  buildDapp(process.argv.slice(2).join(" "))
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
    })
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
} else {
  startServer();
}
