/* Safe Site Cleaner: the human check on log-in and comment forms. Runs only where a protected form is shown. */
(function () {
	'use strict';
	var cfg = window.SSCHuman || {};
	if (!window.fetch || !window.crypto || !crypto.subtle || !window.TextEncoder) {
		document.querySelectorAll('.ssc-hc').forEach(ask); // Too old to solve the puzzle, so ask the sum.
		return;
	}
	var enc = new TextEncoder();

	function hex(buf) {
		return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
	}

	/* Tries numbers in batches until one hashes to the server's challenge. */
	function solve(c) {
		var n = 0, size = 400;
		return new Promise(function (resolve, reject) {
			(function batch() {
				var from = n, jobs = [];
				for (; n <= c.max && n < from + size; n++) { jobs.push(crypto.subtle.digest('SHA-256', enc.encode(c.salt + n))); }
				if (!jobs.length) { reject(new Error('not found')); return; }
				Promise.all(jobs).then(function (hashes) {
					for (var i = 0; i < hashes.length; i++) {
						if (hex(hashes[i]) === c.challenge) { resolve(from + i); return; }
					}
					setTimeout(batch, 0); // Let the page breathe between batches.
				}, reject);
			})();
		});
	}

	/* Shows the sum. Only a visible answer box is required, so a hidden one never blocks the form. */
	function ask(box) {
		var status = box.querySelector('.ssc-hc-status'), q = box.querySelector('.ssc-hc-ask');
		if (status) { status.hidden = true; }
		if (q) { q.hidden = false; q.querySelector('input[name="ssc_hq"]').required = true; }
	}

	function init(box) {
		var form = box.closest('form');
		var field = box.querySelector('input[name="ssc_hc"]');
		var status = box.querySelector('.ssc-hc-status');
		var label = status && status.querySelector('span');
		var q = box.querySelector('.ssc-hc-ask');
		var asking = box.getAttribute('data-style') === 'question';
		var started = null;
		if (!form || !field) { return; }

		function say(state, text) {
			if (!status) { return; }
			status.setAttribute('data-state', state);
			if (label && text) { label.textContent = text; }
		}

		function start() {
			if (started) { return started; }
			started = fetch(cfg.endpoint + '?form=' + encodeURIComponent(box.getAttribute('data-form')), { credentials: 'omit', cache: 'no-store' })
				.then(function (r) { if (!r.ok) { throw new Error(String(r.status)); } return r.json(); })
				.then(function (c) {
					if (c.question) { // The site asks a sum: use a fresh one, in case this page came from a cache.
						q.querySelector('.ssc-hc-q').textContent = c.question;
						q.querySelector('input[name="ssc_hq_t"]').value = c.token;
						return;
					}
					return solve(c).then(function (number) {
						field.value = btoa(JSON.stringify({ salt: c.salt, number: number, challenge: c.challenge, signature: c.signature }));
						say('ok', cfg.verified);
					});
				})
				.catch(function () { asking = true; ask(box); });
			return started;
		}

		form.addEventListener('submit', function (e) {
			if (field.value || asking) { return; }
			e.preventDefault();
			say('wait', cfg.wait);
			var submitter = e.submitter;
			start().then(function () {
				if (!field.value && !asking) { return; }
				if (asking && !q.querySelector('input[name="ssc_hq"]').value) { q.querySelector('input[name="ssc_hq"]').focus(); return; }
				if (form.requestSubmit) { form.requestSubmit(submitter && submitter.form === form ? submitter : undefined); } else { form.submit(); }
			});
		});

		// A log-in page is there to be used, so start at once. A comment form waits until someone is near it.
		if (box.getAttribute('data-form') !== 'comments' || !('IntersectionObserver' in window)) {
			start();
		} else {
			var seen = new IntersectionObserver(function (entries) {
				if (entries.some(function (x) { return x.isIntersecting; })) { seen.disconnect(); start(); }
			}, { rootMargin: '400px' });
			seen.observe(form);
			form.addEventListener('focusin', start, { once: true });
		}
	}

	document.querySelectorAll('.ssc-hc').forEach(function (box) {
		if (box.getAttribute('data-style') === 'question') { ask(box); }
		init(box);
	});
}());
