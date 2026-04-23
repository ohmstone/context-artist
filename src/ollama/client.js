import { Ollama } from 'ollama'

const ollama = new Ollama()

/**
 * Stream a completion.
 * objective: { slug, systemPrompt, seedChat: [{role, content}] }
 * versionOpts: { think: boolean, options: { temperature, top_k, top_p, min_p } }
 * onToken: ({ delta }) => void
 */
export async function runStream(objective, input, model, onToken, versionOpts = {}) {
  const { think = false, options = {} } = versionOpts

  const messages = [
    { role: 'system', content: objective.systemPrompt },
    ...(objective.seedChat ?? []),
    { role: 'user', content: input },
  ]

  const ollamaOptions = {}
  for (const [k, v] of Object.entries(options)) {
    if (v !== null && v !== undefined) ollamaOptions[k] = v
  }

  const chatParams = {
    model,
    messages,
    stream: true,
    logprobs: true,
    options: Object.keys(ollamaOptions).length > 0 ? ollamaOptions : undefined,
  }
  chatParams.think = think === true

  let output = ''
  let tokens_in = 0
  let tokens_out = 0
  let load_duration_ns = 0
  let total_duration_ns = 0
  const logprobs = []

  const stream = await ollama.chat(chatParams)
  for await (const chunk of stream) {
    const delta = chunk.message?.content ?? ''
    if (delta) {
      output += delta
      const lp = chunk.logprobs?.[0]
      if (lp && typeof lp.logprob === 'number') {
        logprobs.push({ token: delta, logprob: lp.logprob })
      }
      onToken({ delta })
    }
    if (chunk.prompt_eval_count) tokens_in = chunk.prompt_eval_count
    if (chunk.eval_count) tokens_out = chunk.eval_count
    if (chunk.load_duration) load_duration_ns = chunk.load_duration
    if (chunk.total_duration) total_duration_ns = chunk.total_duration

    if (chunk.message?.thinking && onToken.onThinking) {
      onToken.onThinking({ delta: chunk.message.thinking })
    }
  }

  let mean_logprob = null
  let logprobAvailable = false
  if (logprobs.length > 0) {
    const values = logprobs.map(t => t.logprob)
    mean_logprob = values.reduce((a, b) => a + b, 0) / values.length
    logprobAvailable = true
  }

  const coldStart = load_duration_ns > 100_000_000
  const inference_ns = total_duration_ns > 0 ? total_duration_ns - load_duration_ns : 0
  const latency_ms = inference_ns > 0 ? Math.round(inference_ns / 1_000_000) : 0

  return {
    output,
    logprobs: logprobs.length > 0 ? logprobs : null,
    metrics: { tokens_in, tokens_out, mean_logprob, latency_ms, logprobAvailable, coldStart },
  }
}
