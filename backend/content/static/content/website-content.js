/* The Website content pages: is the website up to date, hours, previews of chosen photos, unsaved changes.
   Without this script the form still works. */
(function () {
    "use strict";

    var all = function (selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); };
    var changed = function (input) {
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
    };

    var LINES = {
        live: "The website shows everything saved here.",
        building: "Publishing. The website is being built, this takes a few minutes.",
        waiting: "Some saved changes are not on the website yet.",
        unknown: "The website could not be checked just now."
    };
    var state = document.querySelector("[data-wc-state]");
    if (state) {
        var line = state.querySelector("[data-wc-line]");
        var check = function () {
            fetch(state.getAttribute("data-wc-state"), { headers: { Accept: "application/json" } })
                .then(function (response) { return response.json(); })
                .then(function (data) {
                    line.textContent = LINES[data.state] || LINES.unknown;
                    state.setAttribute("data-state", data.state);
                    if (data.state === "building") { window.setTimeout(check, 15000); }
                })
                .catch(function () { line.textContent = LINES.unknown; });
        };
        check();
    }

    /* opening hours */
    all("[data-wc-hours]").forEach(function (table) {
        var rows = all("[data-day]", table).map(function (row) {
            var times = all("input[type=time]", row);
            return { row: row, open: times[0], close: times[1], closed: row.querySelector("input[type=checkbox]") };
        });
        var sync = function () { rows.forEach(function (r) { r.row.classList.toggle("is-closed", r.closed.checked); }); };
        rows.forEach(function (r) {
            [r.open, r.close].forEach(function (time) {
                time.addEventListener("input", function () { if (time.value) { r.closed.checked = false; sync(); } });
            });
            r.closed.addEventListener("change", sync);
        });
        var fill = function (week) {
            week.forEach(function (day, n) {
                rows[n].open.value = day.open;
                rows[n].close.value = day.close;
                rows[n].closed.checked = day.closed;
            });
            changed(rows[0].closed);
            sync();
        };
        var copy = table.querySelector("[data-wc-copy]");
        copy.hidden = false;
        copy.addEventListener("click", function () {
            var first = { open: rows[0].open.value, close: rows[0].close.value, closed: rows[0].closed.checked };
            fill(rows.map(function () { return first; }));
        });
        table.wcFill = fill;
        sync();
    });

    all("[data-wc-original]").forEach(function (button) {
        button.hidden = false;
        button.addEventListener("click", function () {
            var row = button.closest("[data-wc-row]");
            var table = row.querySelector("[data-wc-hours]");
            var value = button.getAttribute("data-wc-original");
            if (table) { table.wcFill(JSON.parse(value)); return; }
            var input = row.querySelector("input, textarea, select");
            input.value = value;
            changed(input);
            input.focus();
        });
    });

    /* photos */
    all("[data-wc-picture]").forEach(function (box) {
        var img = box.querySelector("[data-wc-img]");
        var file = box.querySelector("input[type=file]");
        var name = box.querySelector("[data-wc-file]");
        var more = box.querySelector("[data-wc-more]");
        var focus = box.querySelector("select");
        var original = img.getAttribute("src");
        var url = "";
        file.addEventListener("change", function () {
            if (url) { URL.revokeObjectURL(url); }
            url = file.files[0] ? URL.createObjectURL(file.files[0]) : "";
            img.src = url || original;
            name.textContent = file.files[0] ? file.files[0].name : "";
            if (more && url) { more.hidden = false; }
        });
        if (focus) {
            focus.addEventListener("change", function () {
                img.style.objectPosition = focus.value.split(",").join("% ") + "%";
            });
        }
    });

    /* the part of the page being looked at */
    var jumps = all("[data-wc-jump]");
    if (jumps.length && "IntersectionObserver" in window) {
        var seen = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (!entry.isIntersecting) { return; }
                jumps.forEach(function (a) {
                    if (a.hash === "#" + entry.target.id) { a.setAttribute("aria-current", "true"); } else { a.removeAttribute("aria-current"); }
                });
            });
        }, { rootMargin: "-15% 0px -70% 0px" });
        all(".wc-card").forEach(function (card) { seen.observe(card); });
    }

    var form = document.querySelector("[data-wc-form]");
    if (form) {
        var dirty = false;
        var note = form.querySelector("[data-wc-dirty]");
        var mark = function () { dirty = true; note.hidden = false; };
        form.addEventListener("input", mark);
        form.addEventListener("change", mark);
        document.addEventListener("submit", function () { dirty = false; });
        window.addEventListener("beforeunload", function (event) {
            if (dirty) { event.preventDefault(); }
        });
        var wrong = form.querySelector(".is-wrong");
        if (wrong) { wrong.scrollIntoView({ block: "center" }); }
    }
})();
