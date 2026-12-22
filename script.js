(function () {
  "use strict";
  var BASE = "/var/www/html/public";
  var FILES = {
    "/var/www/html/public/index.html": "<h1>Welcome to the demo shop</h1> (public page)",
    "/var/www/html/public/about.html": "<p>About us - public page.</p>",
    "/var/www/html/public/images/logo.txt": "[fake logo image data - public]",
    "/var/www/html/private/config.txt": "DB_HOST=db.internal\nDB_USER=shop_admin\nDB_PASSWORD=fake-demo-password-123",
    "/var/www/secret.key": "-----BEGIN FAKE PRIVATE KEY----- demo only -----END FAKE PRIVATE KEY-----",
    "/etc/passwd": "root:x:0:0:root:/root:/bin/bash\ndemo:x:1000:1000:demo:/home/demo:/bin/bash (fake contents)"
  };
  var TREE = [
    ["/etc/passwd", "etc/passwd  (system file - never public)", true],
    ["/var/www/secret.key", "var/www/secret.key  (private key - never public)", true],
    ["/var/www/html/private/config.txt", "var/www/html/private/config.txt  (secrets - never public)", true],
    ["/var/www/html/public/index.html", "var/www/html/public/index.html", false],
    ["/var/www/html/public/about.html", "var/www/html/public/about.html", false],
    ["/var/www/html/public/images/logo.txt", "var/www/html/public/images/logo.txt", false]
  ];
  function $(id) { return document.getElementById(id); }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function mode() {
    var r = document.querySelector('input[name="mode"]:checked');
    return r ? r.value : "unsafe";
  }
  function decodeOnce(s) {
    try { return decodeURIComponent(s); } catch (e) { return null; }
  }
  function decodeFully(s) {
    var prev = s;
    for (var i = 0; i < 5; i++) {
      var next = decodeOnce(prev);
      if (next === null) return null;
      if (next === prev) return prev;
      prev = next;
    }
    return prev;
  }
  // Resolve "." and ".." segments the way an operating system path lookup does.
  function normalize(path) {
    var parts = path.split("/"), out = [];
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p === "" || p === ".") continue;
      if (p === "..") { out.pop(); continue; }
      out.push(p);
    }
    return "/" + out.join("/");
  }
  function insideBase(path) {
    return path === BASE || path.indexOf(BASE + "/") === 0;
  }
  function renderTree(hitPath) {
    var html = "/\n";
    TREE.forEach(function (row) {
      var cls = row[0] === hitPath ? "hit" : (row[2] ? "secret" : "");
      html += '  <span class="' + cls + '">' + escapeHtml(row[1]) + "</span>\n";
    });
    $("tree").innerHTML = html;
  }
  function run() {
    var raw = $("fileInput").value;
    $("endpointEcho").textContent = raw;
    var steps = [], verdict = $("verdict"), body = $("bodyOut");
    function finish(cls, text, bodyText) {
      $("steps").innerHTML = steps.map(function (s) { return "<li>" + escapeHtml(s) + "</li>"; }).join("");
      verdict.className = "verdict " + cls;
      verdict.textContent = text;
      body.textContent = bodyText;
    }
    if (!raw.trim()) {
      steps.push("Validation: the file parameter is empty, so the request is rejected before any path handling.");
      renderTree("");
      finish("blocked", "400 Bad Request - file parameter is required.", "(no body)");
      return;
    }
    var safe = mode() === "safe";
    var decoded = safe ? decodeFully(raw.trim()) : decodeOnce(raw.trim());
    if (decoded === null) {
      steps.push("URL-decoding failed: malformed percent-encoding in the input.");
      renderTree("");
      finish("blocked", "400 Bad Request - malformed encoding.", "(no body)");
      return;
    }
    steps.push(safe
      ? "Safe server decodes repeatedly until stable: " + JSON.stringify(raw.trim()) + " becomes " + JSON.stringify(decoded) + "."
      : "Web framework decodes the parameter once: " + JSON.stringify(raw.trim()) + " becomes " + JSON.stringify(decoded) + ".");
    if (decoded.indexOf("\u0000") !== -1) {
      steps.push("The decoded input contains a null byte, a classic trick to truncate paths in older systems. Rejected.");
      renderTree("");
      finish("blocked", "400 Bad Request - null byte in path.", "(no body)");
      return;
    }
    var slashed = decoded.replace(/\\/g, "/");
    if (slashed !== decoded) steps.push("Backslashes converted to slashes (Windows paths behave the same way): " + slashed);
    var joined = slashed.charAt(0) === "/" ? slashed : BASE + "/" + slashed;
    steps.push(slashed.charAt(0) === "/"
      ? "Input is an absolute path, so joining keeps it as-is: " + joined
      : "Joined onto the public folder: " + BASE + "/ + " + slashed + " = " + joined);
    var resolved = normalize(joined);
    steps.push("Normalization resolves dot segments: " + joined + " resolves to " + resolved + ".");
    if (slashed.indexOf("....") !== -1) {
      steps.push("Note: \"....\" is a literal folder name, not a dot segment, so it does not climb. It only becomes dangerous against naive filters that delete \"../\" once and turn \"....//\" into \"../\".");
    }
    var inside = insideBase(resolved);
    steps.push(inside
      ? "Resolved path is inside the allowed base " + BASE + "/."
      : "Resolved path ESCAPES the allowed base " + BASE + "/.");
    if (safe && !inside) {
      steps.push("Safe server allow-list check: canonical path must start with the base directory. It does not, so the request is refused before any file is opened.");
      renderTree(resolved);
      finish("blocked", "403 Forbidden - path escapes the public folder. Traversal blocked.", "(no file contents leaked)");
      return;
    }
    if (Object.prototype.hasOwnProperty.call(FILES, resolved)) {
      renderTree(resolved);
      if (inside) {
        steps.push("File exists inside the public folder. Served normally.");
        finish("served", "200 OK - served " + resolved, FILES[resolved]);
      } else {
        steps.push("Unsafe server never checked where the resolved path landed, so it happily serves a file outside the public folder.");
        finish("escaped", "200 OK - TRAVERSAL SUCCEEDED: served " + resolved + " from outside the public folder.", FILES[resolved]);
      }
      return;
    }
    renderTree(resolved);
    steps.push("No file exists at the resolved path in the virtual tree.");
    finish("notfound", "404 Not Found - nothing at " + resolved, "(no body)");
  }
  $("goBtn").addEventListener("click", run);
  $("fileInput").addEventListener("input", function () { $("endpointEcho").textContent = $("fileInput").value; });
  $("fileInput").addEventListener("keydown", function (ev) { if (ev.key === "Enter") run(); });
  Array.prototype.forEach.call(document.querySelectorAll("#presets button"), function (b) {
    b.addEventListener("click", function () {
      $("fileInput").value = b.getAttribute("data-file");
      run();
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('input[name="mode"]'), function (r) {
    r.addEventListener("change", run);
  });
  renderTree("");
})();
