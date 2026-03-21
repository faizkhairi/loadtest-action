import * as core from '@actions/core'
import * as github from '@actions/github'
import { execSync } from 'child_process'

interface LoadTestResult {
  totalRequests: number
  successfulRequests: number
  failedRequests: number
  totalTime: number
  avgLatency: number
  minLatency: number
  maxLatency: number
  p50: number
  p95: number
  p99: number
  rps: number
  statusCodes: Record<string, number>
}

async function run(): Promise<void> {
  try {
    const url = core.getInput('url', { required: true })
    const requests = parseInt(core.getInput('requests'))
    const concurrency = parseInt(core.getInput('concurrency'))
    const method = core.getInput('method').toUpperCase()
    const headers = core.getInput('headers')
    const body = core.getInput('body')
    const threshold = parseInt(core.getInput('threshold'))
    const shouldComment = core.getInput('comment') === 'true'
    const token = core.getInput('token')

    core.info(`Running load test: ${method} ${url}`)
    core.info(`Requests: ${requests}, Concurrency: ${concurrency}`)

    const results = await runLoadTest({
      url,
      requests,
      concurrency,
      method,
      headers: headers ? JSON.parse(headers) : {},
      body
    })

    core.setOutput('avg', results.avgLatency.toFixed(1))
    core.setOutput('p50', results.p50.toFixed(1))
    core.setOutput('p95', results.p95.toFixed(1))
    core.setOutput('p99', results.p99.toFixed(1))
    core.setOutput('rps', results.rps.toFixed(1))
    core.setOutput('errors', results.failedRequests.toString())
    core.setOutput('results', JSON.stringify(results))

    core.info(`Results: avg=${results.avgLatency.toFixed(1)}ms p95=${results.p95.toFixed(1)}ms rps=${results.rps.toFixed(1)}`)

    if (shouldComment && github.context.payload.pull_request) {
      await postComment(token, results, url, method, requests, concurrency)
    }

    if (threshold > 0 && results.p95 > threshold) {
      core.setFailed(
        `P95 latency ${results.p95.toFixed(1)}ms exceeds threshold ${threshold}ms`
      )
    }
  } catch (error) {
    if (error instanceof Error) core.setFailed(error.message)
  }
}

interface LoadTestOptions {
  url: string
  requests: number
  concurrency: number
  method: string
  headers: Record<string, string>
  body: string
}

async function runLoadTest(opts: LoadTestOptions): Promise<LoadTestResult> {
  const latencies: number[] = []
  const statusCodes: Record<string, number> = {}
  let failedRequests = 0

  const startTime = Date.now()

  const batches = Math.ceil(opts.requests / opts.concurrency)

  for (let batch = 0; batch < batches; batch++) {
    const batchSize = Math.min(opts.concurrency, opts.requests - batch * opts.concurrency)
    const promises: Promise<void>[] = []

    for (let i = 0; i < batchSize; i++) {
      promises.push(
        (async () => {
          const reqStart = Date.now()
          try {
            const fetchOpts: RequestInit = {
              method: opts.method,
              headers: {
                'User-Agent': 'loadtest-action/1.0',
                ...opts.headers
              }
            }

            if (opts.body && ['POST', 'PUT', 'PATCH'].includes(opts.method)) {
              fetchOpts.body = opts.body
              if (!opts.headers['Content-Type']) {
                ;(fetchOpts.headers as Record<string, string>)['Content-Type'] =
                  'application/json'
              }
            }

            const res = await fetch(opts.url, fetchOpts)
            const latency = Date.now() - reqStart
            latencies.push(latency)

            const code = res.status.toString()
            statusCodes[code] = (statusCodes[code] || 0) + 1

            if (!res.ok) failedRequests++
          } catch {
            const latency = Date.now() - reqStart
            latencies.push(latency)
            failedRequests++
            statusCodes['ERR'] = (statusCodes['ERR'] || 0) + 1
          }
        })()
      )
    }

    await Promise.all(promises)
  }

  const totalTime = Date.now() - startTime
  latencies.sort((a, b) => a - b)

  const sum = latencies.reduce((a, b) => a + b, 0)
  const avgLatency = sum / latencies.length

  return {
    totalRequests: latencies.length,
    successfulRequests: latencies.length - failedRequests,
    failedRequests,
    totalTime,
    avgLatency,
    minLatency: latencies[0] || 0,
    maxLatency: latencies[latencies.length - 1] || 0,
    p50: percentile(latencies, 50),
    p95: percentile(latencies, 95),
    p99: percentile(latencies, 99),
    rps: (latencies.length / totalTime) * 1000,
    statusCodes
  }
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0
  const idx = Math.ceil((p / 100) * sorted.length) - 1
  return sorted[Math.max(0, idx)]
}

async function postComment(
  token: string,
  results: LoadTestResult,
  url: string,
  method: string,
  requests: number,
  concurrency: number
): Promise<void> {
  const octokit = github.getOctokit(token)
  const { owner, repo } = github.context.repo
  const prNumber = github.context.payload.pull_request!.number

  const statusCodesStr = Object.entries(results.statusCodes)
    .map(([code, count]) => `${code}: ${count}`)
    .join(', ')

  const body = `## Load Test Results

| Metric | Value |
|--------|-------|
| **Target** | \`${method} ${url}\` |
| **Requests** | ${requests} (concurrency: ${concurrency}) |
| **Avg Latency** | ${results.avgLatency.toFixed(1)} ms |
| **P50** | ${results.p50.toFixed(1)} ms |
| **P95** | ${results.p95.toFixed(1)} ms |
| **P99** | ${results.p99.toFixed(1)} ms |
| **RPS** | ${results.rps.toFixed(1)} |
| **Errors** | ${results.failedRequests} / ${results.totalRequests} |
| **Status Codes** | ${statusCodesStr} |
| **Total Time** | ${(results.totalTime / 1000).toFixed(2)}s |

<sub>Powered by <a href="https://github.com/faizkhairi/loadtest-action">loadtest-action</a></sub>`

  // Find existing comment to update
  const { data: comments } = await octokit.rest.issues.listComments({
    owner,
    repo,
    issue_number: prNumber
  })

  const existing = comments.find(
    (c) => c.body?.includes('## Load Test Results') && c.user?.type === 'Bot'
  )

  if (existing) {
    await octokit.rest.issues.updateComment({
      owner,
      repo,
      comment_id: existing.id,
      body
    })
    core.info(`Updated existing PR comment #${existing.id}`)
  } else {
    await octokit.rest.issues.createComment({
      owner,
      repo,
      issue_number: prNumber,
      body
    })
    core.info('Posted load test results as PR comment')
  }
}

run()
