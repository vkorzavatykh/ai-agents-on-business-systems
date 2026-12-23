import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import { SqliteSaver } from '@langchain/langgraph-checkpoint-sqlite';

import type { AppliedChange, Change } from '../crm-simulator/crm-simulator.ts';

// The workflow that the checks run: draft a change to a customer's discount, then write it to the CRM.
//
// The model is simulated: the draft is always the same. Each step prints its name when it starts, so
// that a test can see which steps a worker process executed.

const State = Annotation.Root({
  customerId: Annotation<string>,
  /** The drafted change. It is saved before the write starts. */
  change: Annotation<Change>,
  /** What the CRM answered. It stays unset for as long as no answer has arrived. */
  stored: Annotation<AppliedChange>,
});

/**
 * One run of the workflow is one thread. With `durability: 'sync'` LangGraph saves the checkpoint before
 * the next step starts, so the draft is on disk before the write begins. By default it saves the
 * checkpoint while the next step is already running.
 */
export const run = {
  configurable: { thread_id: 'discount-for-customer-1' },
  durability: 'sync',
} as const;

/** Builds the workflow on top of a SQLite file, where LangGraph keeps the state of the run. */
export function openDiscountWorkflow(options: { crmUrl: string; checkpointFile: string }) {
  const checkpointer = SqliteSaver.fromConnString(options.checkpointFile);

  const graph = new StateGraph(State)
    .addNode('draft', (state) => {
      console.log('draft');
      return { change: { customerId: state.customerId, discountPercent: 15 } };
    })
    .addNode('write', async (state) => {
      console.log('write');
      const response = await fetch(`${options.crmUrl}/changes`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(state.change),
      });
      if (!response.ok) {
        throw new Error(`The CRM answered ${response.status}`);
      }
      return { stored: (await response.json()) as AppliedChange };
    })
    .addEdge(START, 'draft')
    .addEdge('draft', 'write')
    .addEdge('write', END)
    .compile({ checkpointer });

  return {
    graph,
    close: () => {
      checkpointer.db.close();
    },
  };
}
