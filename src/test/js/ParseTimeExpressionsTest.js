
import assert from "node:assert/strict";
import { test } from "node:test";
import { fromParser } from "../../main/js/doc.js";
import { generateISD } from "../../main/js/isd.js";
import { close } from "./utils/close.js";
import { getIMSC1Document } from "./utils/getIMSC1Document.js";
import { createSAXParser } from "./utils/saxParser.js";

test("Parse Time Expressions", async () => {
  const doc = await getIMSC1Document("./src/test/resources/unit-tests/timeExpressions.ttml");
  close(doc.body.contents[0].contents[0].begin, 1.2, 1e-10);
  close(doc.body.contents[0].contents[1].begin, 72, 1e-10);
  close(doc.body.contents[0].contents[2].begin, 4320, 1e-10);
  close(doc.body.contents[0].contents[3].begin, 24 / 24000 * 1001, 1e-10);
  close(doc.body.contents[0].contents[4].begin, 2, 1e-10);
  close(doc.body.contents[0].contents[5].begin, 3723, 1e-10);
  close(doc.body.contents[0].contents[6].begin, 3723.235, 1e-10);
  close(doc.body.contents[0].contents[7].begin, 3723.235, 1e-10);
  close(doc.body.contents[0].contents[8].begin, 3600 + 2 * 60 + 3 + 20 / 24000 * 1001, 1e-10);
  close(doc.body.contents[0].contents[9].begin, 360000.1, 1e-10);
  close(doc.body.contents[0].contents[10].begin, 360000 + 100 / 24000 * 1001, 1e-10);
});

function parseTiming(cues, params = "", container = "par") {
  return fromParser(`<tt xmlns="http://www.w3.org/ns/ttml" xml:lang="en"
      xmlns:ttp="http://www.w3.org/ns/ttml#parameter" ${params}>
    <body><div timeContainer="${container}">${cues}</div></body>
  </tt>`, { warn: assert.fail, error: assert.fail, fatal: assert.fail }, null, createSAXParser());
}

test("Adjacent cues switch at the exact clock time (issue #161)", () => {
  const doc = parseTiming(`
    <p begin="91s" end="91.96s">First</p>
    <p begin="00:01:31.960" end="91.96000000000001s">Second</p>`);
  assert.deepEqual(doc.getMediaTimeEvents(), [0, 91, 91.96, 91.96000000000001]);
  const region = generateISD(doc, 91.96).contents[0];
  const paragraphs = region.contents[0].contents[0].contents;
  assert.deepEqual(paragraphs.map(p => p.contents[0].text), ["Second"]);
  assert.deepEqual(generateISD(doc, 91.96000000000001).contents[0].contents, []);
});

test("Frame, tick and decimal offsets share one timeline across sequential containers", () => {
  const doc = parseTiming(`
    <p dur="792f">Frames</p>
    <p dur="24t">Ticks</p>
    <div begin="100ms"><p begin="0.2s" dur="0.07h" end="1.15m">Nested</p></div>`,
    "ttp:frameRate=\"24\" ttp:frameRateMultiplier=\"1000 1001\"", "seq");
  assert.deepEqual(doc.getMediaTimeEvents(), [0, 33.033, 34.034, 34.134, 34.334, 103.134]);
  const chain = parseTiming("<p dur=\"0.1s\">X</p>".repeat(10), "", "seq");
  assert.deepEqual(chain.getMediaTimeEvents(), [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]);
});

test("High precision intervals survive conversion to numeric event times", () => {
  const doc = parseTiming(`
    <p begin="0.12345678901234012ms" end="0.00012345678901234014s">Short</p>
    <p begin="8.100000000000001s" dur="1.000000000000001s">Sum</p>
    <p begin="9.100000000000002s" end="10s">Next</p>`);
  assert.deepEqual(doc.getMediaTimeEvents(), [
    0, 0.00012345678901234011, 0.00012345678901234014, 8.100000000000001, Number("9.100000000000002"), 10,
  ]);
});
