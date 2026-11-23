# Johnny

A browser workspace for Johnny's simplified decimal Von Neumann computer. Serve this directory with any static HTTP server. The simulator runs locally in the browser. RAM, microcode, and preferences are stored in browser storage.

The default and Bonsai instruction sequences and `.ram` and `.mc` formats are based on [Johnny 2.0 by TobisMa](https://github.com/TobisMa/johnny/tree/20c86d316a844fc0fef6483f8ade99d48de0b13e), which builds on [David Laubersheimer’s web port](https://github.com/laubersheini/johnny) of [Peter Dauscher’s original Johnny simulator](https://sourceforge.net/projects/johnnysimulator/). Johnny 2.0 is Copyright (C) 2019, 2021 David Laubersheimer. The toolbar, RAM editor, control-unit view, and bus diagram follow that edition. The install icons come from that project.

The modern workspace, including its HTML, styles, CPU diagram, simulator code, and offline support, was last modified on 2026-11-23 and is distributed under the [GNU Affero General Public License v3 or later](LICENSE). The files in this directory are the corresponding source. The license applies to this simulator directory.

When releasing changed simulator assets, update the matching `?v=` values in `index.html` and `app.js` and the version in `service-worker.js`. This keeps the HTML, styles, modules, and SVGs together through browser and offline cache updates.
