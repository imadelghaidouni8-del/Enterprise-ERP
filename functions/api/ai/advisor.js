import { handleAiAdvisor } from '../../../worker.js';

export async function onRequestPost(context) {
  return handleAiAdvisor(context.request, context.env);
}
