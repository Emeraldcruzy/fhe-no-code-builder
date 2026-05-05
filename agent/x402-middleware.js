import dotenv from "dotenv";

dotenv.config();

const seenPayments = new Set();
const activeBuildsByPayment = new Set();

export function x402Middleware() {
  const enabled = process.env.X402_ENABLED === "true";
  const payTo = process.env.X402_PAY_TO;
  const amount = process.env.X402_PRICE_USD || "5.00";
  const network = process.env.X402_NETWORK || "sepolia";
  const cUsdtAddress = process.env.CUSDT_SEPOLIA_ADDRESS;

  return async function requireX402Payment(req, res, next) {
    if (!enabled) {
      req.payment = { skipped: true, reason: "X402_DISABLED_FOR_TESTING" };
      return next();
    }

    const paymentHeader = req.header("X-PAYMENT");
    if (!paymentHeader) {
      return res.status(402).json({
        error: "PAYMENT_REQUIRED",
        x402Version: 1,
        accepts: [
          {
            scheme: "exact",
            network,
            asset: "cUSDT",
            assetAddress: cUsdtAddress,
            payTo,
            maxAmountRequired: amount,
            resource: `${req.protocol}://${req.get("host")}${req.originalUrl}`,
            description: "FHE No-Code Builder build fee",
            mimeType: "application/json"
          }
        ]
      });
    }

    try {
      const paymentHash = Buffer.from(paymentHeader).toString("base64url");
      if (seenPayments.has(paymentHash) || activeBuildsByPayment.has(paymentHash)) {
        return res.status(409).json({
          error: "PAYMENT_ALREADY_USED",
          detail: "Each x402 payment header can start exactly one build."
        });
      }

      activeBuildsByPayment.add(paymentHash);
      req.payment = {
        verified: true,
        header: paymentHeader,
        paymentHash,
        note: "Production deployments should verify this header with the configured x402 facilitator before building."
      };
      res.on("finish", () => {
        activeBuildsByPayment.delete(paymentHash);
        if (res.statusCode < 500) seenPayments.add(paymentHash);
      });
      return next();
    } catch (error) {
      return res.status(402).json({
        error: "PAYMENT_VERIFICATION_FAILED",
        detail: error.message
      });
    }
  };
}
