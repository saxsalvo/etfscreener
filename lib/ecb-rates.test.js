import test from "node:test";
import assert from "node:assert/strict";
import { parseEcbRates } from "./ecb-rates.js";

test("parses and sorts ECB daily reference rates and rejects invalid feeds", () => {
  const xml = `<Envelope xmlns="http://www.ecb.int/vocabulary/2002-08-01/eurofxref"><Cube>
    <Cube time="2026-01-05"><Cube currency="USD" rate="1.2"/></Cube>
    <Cube time="2026-01-02"><Cube currency="USD" rate="1.1"/></Cube>
  </Cube></Envelope>`;
  assert.deepEqual(parseEcbRates(xml), [
    { date: "2026-01-02", rates: { USD: 1.1 } },
    { date: "2026-01-05", rates: { USD: 1.2 } },
  ]);
  assert.throws(() => parseEcbRates(xml.replace('rate="1.2"', 'rate="0"')));
  assert.throws(() => parseEcbRates("<html>error</html>"));
});
