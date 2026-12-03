import { inspectInput } from './input-data.js';

self.onmessage = ({ data }) => {
  try {
    self.postMessage(inspectInput(data));
  } catch {
    self.postMessage(null);
  }
};
