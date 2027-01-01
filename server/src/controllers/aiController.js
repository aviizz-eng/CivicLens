import {
  analyzeIssueImage,
  checkOllamaStatus,
  generateComplaintDraft,
} from '../services/aiService.js';
import { generateComplaintSchema } from '../validators/aiValidators.js';

export async function getAiStatus(_req, res, next) {
  try {
    const status = await checkOllamaStatus();
    return res.json(status);
  } catch (error) {
    return next(error);
  }
}

export async function analyzePhoto(req, res, next) {
  try {
    const result = await analyzeIssueImage({
      buffer: req.file.buffer,
      mimeType: req.detectedImage.mimeType,
    });
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function createComplaintDraft(req, res, next) {
  try {
    const parsed = generateComplaintSchema.parse(req.body);
    const result = await generateComplaintDraft(parsed);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}
