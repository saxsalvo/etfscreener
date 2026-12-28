import { researchPermutation } from "../../lib/seasonality-research.js";

self.onmessage = ({ data }) => {
  try {
    const result = researchPermutation(data.history, data.start, data.end, data.options, data.ticker, {
      iterations: 1000,
      onProgress: (completed, total) => self.postMessage({ completed, total }),
    });
    self.postMessage({ result });
  } catch (error) {
    self.postMessage({ error: error.message || String(error) });
  }
};
