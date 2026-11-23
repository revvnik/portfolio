// SPDX-License-Identifier: AGPL-3.0-or-later

export function wireDiagram() {
  const byId = (id) => document.getElementById(id);
  const machine = byId("machine");
  const wiring = byId("wiring");
  const editor = byId("ramEditor");
  const narrow = matchMedia("(max-width: 790px)");
  const wireGroups = [...wiring.querySelectorAll(".wire")];
  const operation = (n) => machine.querySelector('[data-op="' + n + '"]');

  let frame = 0;
  function refresh() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      draw();
    });
  }

  function draw() {
    const origin = machine.getBoundingClientRect();
    if (!origin.width || !origin.height) return;
    wiring.setAttribute("viewBox", "0 0 " + origin.width + " " + origin.height);

    const bounds = (element) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      const x = left - origin.left;
      const y = top - origin.top;
      return { x, y, width, height, right: x + width, bottom: y + height };
    };
    const column = (box, fraction = .5) => box.x + box.width * fraction;
    const row = (box, fraction = .5) => box.y + box.height * fraction;
    const route = new Map();
    const add = (id, ...points) => route.set(id, points);

    function place(number, x, y) {
      const button = operation(number);
      const container = bounds(button.offsetParent);
      button.style.left = (x - container.x) + "px";
      button.style.top = (y - container.y) + "px";
    }

    const address = bounds(byId("addressRail"));
    const data = bounds(byId("dataRail"));
    const memory = bounds(byId("ramScroll"));
    const acc = bounds(byId("accBlock"));
    const zero = bounds(byId("zeroLamp"));

    const ramInput = column(memory, .26);
    const ramOutput = column(memory, .74);
    const addressPort = column(memory, .43);
    const dataGap = data.y - memory.bottom;
    add("addressToRam", [addressPort, address.bottom], [addressPort, memory.y]);
    add("dataToRam", [ramInput, data.y], [ramInput, memory.bottom]);
    add("ramToData", [ramOutput, memory.bottom], [ramOutput, data.y]);
    place(1, ramInput, memory.bottom + dataGap * (narrow.matches ? .7 : .59));
    place(2, ramOutput, memory.bottom + dataGap * .33);

    if (narrow.matches) {
      editor.style.removeProperty("transform");
    } else {
      const selected = machine.querySelector(".memory-table tr.is-selected");
      if (selected) {
        const selectedY = row(bounds(selected));
        const editorBox = bounds(editor);
        const offset = Math.max(0, Math.min(memory.height - editorBox.height, selectedY - memory.y - editorBox.height * .3));
        editor.style.transform = "translateY(" + offset + "px)";
        const headerHeight = byId("ramScroll").querySelector("thead").offsetHeight;
        if (selectedY > memory.y + headerHeight && selectedY < memory.bottom) {
          const startY = Math.max(memory.y + offset + 4, Math.min(selectedY, memory.y + offset + editorBox.height - 4));
          add("editorToRam", [editorBox.right, startY], [memory.x, selectedY]);
        }
      }
    }

    const aluInput = column(bounds(byId("aluInput")));
    const aluOutput = column(bounds(operation(15)));
    const accInputY = row(acc, .72);
    add("dataToAcc", [aluInput, data.y], [aluInput, accInputY], [acc.x, accInputY]);
    add("accToData", [aluOutput, acc.bottom], [aluOutput, data.y]);

    if (!byId("controlBody").hidden) {
      const body = bounds(byId("controlBody"));
      const ir = bounds(byId("irBlock"));
      const pc = bounds(byId("pcBlock"));
      const mc = bounds(byId("mcBlock"));
      const guard = bounds(operation(10));
      const dataLink = narrow.matches ? body.x + 3 : body.x + (ir.x - body.x) * .52;
      const irPort = column(ir);
      const pcPort = column(pc);
      const decode = column(ir, .34);

      add("dataToIr", [dataLink, data.y], [dataLink, row(ir)], [ir.x, row(ir)]);
      add("irToAddress", [irPort, ir.y], [irPort, address.bottom]);
      add("pcToAddress", [pcPort, pc.y], [pcPort, address.bottom]);
      add("irToPc", [ir.right, row(pc)], [pc.x, row(pc)]);
      add("irToMc", [decode, ir.bottom], [decode, mc.y]);

      if (narrow.matches) {
        place(3, irPort, body.y + 28);
        place(4, irPort, body.y + 8);
        place(8, pcPort, body.y + 8);
        place(11, pcPort, body.y + 28);
        const outside = body.right + Math.min(4, origin.width - body.right - 1);
        add("zeroToPc", [column(zero), zero.y], [column(zero), zero.y - 6],
          [outside, zero.y - 6], [outside, row(guard)], [guard.right, row(guard)]);
      } else {
        place(3, dataLink, (row(ir) + data.y) * .5);
        place(4, irPort, (ir.y + address.bottom) * .5);
        place(8, pcPort, (pc.y + address.bottom) * .5);
        place(11, (ir.right + pc.x) * .5, row(pc));
        const elbow = (zero.x + guard.right) * .5;
        add("zeroToPc", [zero.x, row(zero)], [elbow, row(zero)], [elbow, row(guard)], [guard.right, row(guard)]);
      }
      place(5, decode, (ir.bottom + mc.y) * .5);
    }

    for (const group of wireGroups) {
      const points = route.get(group.id);
      group.toggleAttribute("hidden", !points);
      if (!points) continue;

      const corners = points.filter(([x, y], i) => i === 0 || x !== points[i - 1][0] || y !== points[i - 1][1]);
      const path = group.querySelector("path");
      const arrow = group.querySelector("polygon");
      if (corners.length < 2) {
        path.removeAttribute("d");
        arrow.removeAttribute("points");
        continue;
      }

      const [px, py] = corners[corners.length - 2];
      const [x, y] = corners.at(-1);
      const segment = Math.hypot(x - px, y - py);
      const dx = (x - px) / segment;
      const dy = (y - py) / segment;
      const stroke = Number.parseFloat(getComputedStyle(path).strokeWidth);
      const depth = Math.min(Math.max(stroke * 1.08, 6), segment * .86);
      const halfWidth = Math.max(stroke * .93, 4);
      const bx = x - dx * depth;
      const by = y - dy * depth;
      corners[corners.length - 1] = [bx, by];
      path.setAttribute("d", corners.map(([a, b], i) => (i ? "L" : "M") + a + " " + b).join(" "));
      arrow.setAttribute("points", x + "," + y + " " + (bx - dy * halfWidth) + "," + (by + dx * halfWidth)
        + " " + (bx + dy * halfWidth) + "," + (by - dx * halfWidth));
    }
  }

  const sizeObserver = new ResizeObserver(refresh);
  for (const id of ["machine", "ramScroll", "ramEditor", "controlBody", "accBlock"]) sizeObserver.observe(byId(id));
  byId("ramScroll").addEventListener("scroll", refresh, { passive: true });
  refresh();
  return refresh;
}
