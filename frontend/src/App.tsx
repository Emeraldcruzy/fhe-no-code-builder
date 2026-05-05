import { useState } from "react";

type BuildResult = {
  buildId: string;
  skill: string;
  skillFile: string;
  contractName: string;
  contractAddress: string;
  liveUrl: string;
  deploymentEnabled: boolean;
  contractDeployEnabled: boolean;
  siteDeployEnabled: boolean;
};

const examples = [
  "build confidential payroll system",
  "build blind auction with encrypted bids",
  "build private yes no voting",
  "build private lending with encrypted collateral",
  "build rwa intelligence dashboard with private sentiment"
];

const agentUrl = import.meta.env.VITE_AGENT_URL || window.location.origin;

export default function App() {
  const [prompt, setPrompt] = useState(examples[0]);
  const [status, setStatus] = useState("Testing mode: builds return preview DApps and do not deploy websites.");
  const [result, setResult] = useState<BuildResult | null>(null);
  const [isBuilding, setIsBuilding] = useState(false);

  async function build() {
    setIsBuilding(true);
    setResult(null);
    setStatus("Classifying prompt and loading reusable FHEVM skill...");

    try {
      const response = await fetch(`${agentUrl}/build`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt })
      });

      if (response.status === 402) {
        const payment = await response.json();
        setStatus(`Payment required: ${payment.accepts?.[0]?.maxAmountRequired || "$5"} cUSDT on Sepolia.`);
        return;
      }

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || error.error || "Build failed");
      }

      const data = (await response.json()) as BuildResult;
      setResult(data);
      if (data.siteDeployEnabled) {
        setStatus("Build deployed to Sepolia and published as a static /dapps site.");
      } else if (data.contractDeployEnabled) {
        setStatus("Sepolia contract deployment complete. Showing preview DApp only, with no new DuckDNS /dapps site.");
      } else {
        setStatus("Preview build complete. Contract and site deployment are disabled for local testing.");
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unknown build error");
    } finally {
      setIsBuilding(false);
    }
  }

  return (
    <main className="shell">
      <section className="hero">
        <div className="eyebrow">Zama FHEVM Hackathon Submission</div>
        <h1>FHE No-Code Builder</h1>
        <p>
          Type a natural-language app request. The agent classifies it into a reusable FHEVM skill,
          gates production builds with x402, and returns a live DApp URL.
        </p>
      </section>

      <section className="builder">
        <label htmlFor="prompt">Natural Language Prompt</label>
        <textarea
          id="prompt"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          placeholder="build confidential payroll"
        />

        <div className="examples">
          {examples.map((example) => (
            <button key={example} type="button" onClick={() => setPrompt(example)}>
              {example}
            </button>
          ))}
        </div>

        <button className="build" type="button" onClick={build} disabled={isBuilding}>
          {isBuilding ? "Building..." : "Build $5"}
        </button>
      </section>

      <section className="status">
        <h2>Live Status</h2>
        <p>{status}</p>
        {result && (
          <div className="result">
            <div>
              <span>Skill</span>
              <strong>{result.skillFile}</strong>
            </div>
            <div>
              <span>Contract</span>
              <strong>{result.contractName}</strong>
            </div>
            <div>
              <span>Mode</span>
              <strong>{result.siteDeployEnabled ? "Sepolia + site" : result.contractDeployEnabled ? "Sepolia + preview" : "Preview only"}</strong>
            </div>
            <a href={result.liveUrl} target="_blank" rel="noreferrer">
              Open DApp
            </a>
          </div>
        )}
      </section>
    </main>
  );
}
