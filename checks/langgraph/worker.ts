import { openDiscountWorkflow, run } from './discount-workflow.ts';

// One worker process. It runs the workflow until the workflow ends or the process dies.
//
//   node worker.ts start  <CRM base URL> <checkpoint file>   starts the run for customer-1
//   node worker.ts resume <CRM base URL> <checkpoint file>   continues the run from its saved state
//
// The workflow prints the name of every step it executes. When the CRM does not answer, the write step
// fails, nothing here handles it, and the process dies with exit code 1, as a crashed worker would.

const [mode, crmUrl, checkpointFile] = process.argv.slice(2);
if (
  (mode !== 'start' && mode !== 'resume') ||
  crmUrl === undefined ||
  checkpointFile === undefined
) {
  console.error('Usage: node worker.ts <start|resume> <CRM base URL> <checkpoint file>');
  process.exit(2);
}

const workflow = openDiscountWorkflow({ crmUrl, checkpointFile });

// With no input, LangGraph continues the thread from its last checkpoint.
await workflow.graph.invoke(mode === 'start' ? { customerId: 'customer-1' } : null, run);

workflow.close();
