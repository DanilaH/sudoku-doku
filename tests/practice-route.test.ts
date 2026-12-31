import { expect, it } from "vitest";
import { puzzles } from "../src/core/bank";
import { practiceRoutes } from "../tools/guide-audit";

// Baseline from 0.15.5 (5553460), one line per practice board. Each move
// encodes the technique initial, one-based two-digit cell, then the digit.
// Intentionally independent of the wording and length of explanations.
const oldRoutes = [
  "g663g814g679c777g783g429s278s181s174c269g083c447g531s125c118g132s026s207c214g039g226c307g486s403s311c588g591c044g058g497c545g504c325g416c292g385g363g452",
  "g321s466c373g559c572g665s714s265c621g447s248s239c221g274s604c633g618s092c073g189g045s545c451g816c762g795g702s133c678g683c409g497c434g529c398g484c416g425c142g156g508g512",
  "c523g536c177g106c314g413c355g367s195c017g034s071s093s221s254c262g276s438c454g449c707g615c692g607c571g757c728g632s679c045g059c768g586c744g568s594c623g559c643g732c681g775g714g801",
  "c244g231c263g275s354s407s458s413s518c603g697c502g319s367s288s549s796c621g536c431g523g709c396g374c217g206s481s737c465g477c556g641c582g676c634g722s565c598g579c774g685c663g654c302g293g742g758",
  "c637g561c775g789s794s706c803g729s072c528g341s047c132g314s056s276c185g179s507c411g238s151c243g065c192g211c737g742s108s374c643g019c654g665c023g034s452c363g544s426c397g445c126g117c296g479c302g483c338g512g357g536",
  "s199s217s659s296s028c382g747s284s309s643c461g106g031c393g488h141s684s609s514s062c425g691s665c702g728s776c754g576c588g762s419c053g507c406g493c444g451s627s089s044c225g139c254g272c613g634s165c178g183c347g365c076g097c529g791c532g546g805g819",
  "s488s497s336s287s429s503c474g549c328g412s376c383g291s756c211g032s765s586c228g132h253c345g363h565s649s194c738g015c747g652s247c236g209c604g151c054g145s794s811c779g803c597g681c612g629s717c444g457c706g725g077c178g081c096g184g028g116",
];

it("proves every hint to completion and preserves all seven practice routes", () => {
  const routes = practiceRoutes(puzzles);
  for (const { stage, moves, number } of routes) {
    const path = moves.map(m =>
      m.technique[0] + String(m.cell + 1).padStart(2, "0") + m.digit
    ).join("");
    expect(path, "#" + number).toBe(oldRoutes[stage - 1]);
  }
  // First use per technique, one-based. Follow the in-game hints, not the solver.
  expect(routes.map(({ number, first }) =>
    [number, first.gap, first.choice, first.single, first.hidden ?? null]
  )).toEqual([
    [311, 1, 4, 7, null],
    [172, 1, 3, 2, null],
    [556, 2, 1, 9, null],
    [257, 2, 1, 5, null],
    [241, 2, 1, 5, null],
    [521, 7, 6, 1, 16],
    [344, 8, 7, 1, 21],
  ]);
  expect(routes[0].moves[6].frames).toBeLessThanOrEqual(4);
  expect(Math.max(...routes.map(r => r.maxFrames))).toBeLessThanOrEqual(5);
  expect(routes.reduce((sum, r) => sum + r.long, 0)).toBeLessThanOrEqual(23);
});
