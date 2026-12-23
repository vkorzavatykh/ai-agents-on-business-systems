// A stand-in for a worker process: it sends one change to the CRM and exits. The tests start it as a
// separate process to show that what the simulator stored outlives the process that sent it.
//
//   node send-change.ts <CRM base URL> <change as JSON>
//
// It exits with 0 when the CRM answers that the change was stored. When no answer arrives, `fetch`
// rejects, nothing handles it, and the process dies with exit code 1, as a crashed worker would.

const [url, change] = process.argv.slice(2);
if (url === undefined || change === undefined) {
  console.error('Usage: node send-change.ts <CRM base URL> <change as JSON>');
  process.exit(2);
}

const response = await fetch(`${url}/changes`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: change,
});
if (!response.ok) {
  console.error(`The CRM answered ${response.status}`);
  process.exit(3);
}
