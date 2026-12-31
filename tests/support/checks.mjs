// A small checklist for the browser tests: prints a line for each check and sets the exit code.
export function checklist(title) {
  let failed = 0;
  let total = 0;
  console.log(`\n${title}`);

  /** Record one check. `got` is printed only when it fails. */
  function ok(name, pass, got = '') {
    total += 1;
    if (!pass) failed += 1;
    console.log(
      `  ${pass ? 'ok  ' : 'FAIL'} ${name}${pass || got === '' ? '' : `  got ${JSON.stringify(got)}`}`,
    );
  }

  /** Check that the page printed no errors or warnings, close the browser and report. */
  async function finish(browser, problems) {
    const seen = [...new Set(problems)];
    ok('no errors or warnings in the console', seen.length === 0, seen.slice(0, 3));
    await browser.close();
    console.log(failed ? `  ${failed} of ${total} failed` : `  all ${total} passed`);
    if (failed) process.exitCode = 1;
  }

  return { ok, finish };
}
