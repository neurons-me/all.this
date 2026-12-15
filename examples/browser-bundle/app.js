// app.js — what a static page writes on top of all.this: a .me, and a .GUI page that shows it.
(function () {
  var A = window.AllThis;
  var root = document.getElementById("root");
  if (!A || typeof A.mount !== "function") {
    var ns = document.getElementById("static-index");
    if (ns && root) root.innerHTML = ns.textContent;
    return;
  }
  var G = A.gui, h = A.React.createElement;

  // .me: the void seed (Me() with no secret) -- a local tree, nothing stored.
  var Me = A.me.default;
  var me = Me();
  me.fleet.trucks[1].fuel(100);
  me.fleet.trucks[2].fuel(200);
  me.fleet.trucks[3].fuel(400);
  me["="]("total", "fleet.trucks[].fuel * 2");
  var identity = me["!"].identity();
  var facts = [
    ['me("fleet.trucks[]")', me("fleet.trucks[]")],
    ['me("fleet.trucks[].fuel")', me("fleet.trucks[].fuel")],
    ['me("total")', me("total")],
  ];

  var N = function (type, id, props, children) {
    var p = Object.assign({}, props || {});
    if (id) p["data-gui-node-id"] = id;
    var node = { type: type, props: p };
    if (children) node.children = children;
    return node;
  };

  // A page-local registry type: .GUI's Layout (top bar, theme toggle) around the index.
  function IndexPage(p) {
    return h(G.Box, { sx: { minHeight: "100vh", bgcolor: "background.default", color: "text.primary" } },
      h(G.Layout, {
        TopBar: {
          title: "all.this",
          // No react-router on a static page: the brand is not a router link.
          homeTo: null,
          elementsRight: [
            { type: "action", props: { element: h(G.Icon, { name: "local_shipping", "data-test": "icon" }) } },
            { type: "action", props: { element: h(G.ThemeModeToggle, {}) } },
          ],
        },
      }, p.children));
  }
  function MeFacts() {
    return h(G.Box, { component: "pre", "data-test": "me-facts", sx: { m: 0, p: 2, borderRadius: 1, bgcolor: "action.hover", fontFamily: "monospace", fontSize: 14, overflowX: "auto" } },
      facts.map(function (f) { return f[0] + "  // " + JSON.stringify(f[1]); }).join("\n") +
      "\nme[\"!\"].identity().hash  // " + String(identity && identity.hash).slice(0, 18) + "…");
  }
  function MeQR() {
    return h(G.Box, { "data-test": "qr", sx: { display: "flex", alignItems: "center", gap: 2 } }, [
      h(G.QRme, { key: "qr", value: "https://fulltrailer.github.io/", variant: "lg" }),
      h(G.Typography, { key: "t", variant: "body2", color: "text.secondary" }, "QR.me · fulltrailer.github.io"),
    ]);
  }

  var spec = N("IndexPage", "page", {}, [
    N("Box", "index", { sx: { maxWidth: 880, mx: "auto", px: 3, py: 5, display: "flex", flexDirection: "column", gap: 3 } }, [
      N("Typography", "title", { variant: "h3", children: "all.this" }),
      N("Typography", "lead", { variant: "body1", color: "text.secondary", children: "One script tag: .GUI " + G.version + " with its theme, .me, cleaker and QR.me, all.this " + A.version + "." }),
      N("Box", "me", { "data-test": "me-total", "data-total": String(me("total")) }, [N("MeFacts", "me-facts")]),
      N("MeQR", "qr"),
    ]),
  ]);

  window.__allThisHandle = A.mount(spec, root, {
    gui: Object.assign({}, G, { registry: Object.assign({}, G.Registry, { IndexPage: IndexPage, MeFacts: MeFacts, MeQR: MeQR }) }),
  });
})();
