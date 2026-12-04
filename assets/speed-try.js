/* Safe Site Cleaner, Speed tab: test a rule on real pages, then apply it or undo it. */
(function () {
	'use strict';
	var ui = window.SSCUI, el = ui.el, api = ui.api, box = ui.box;
	var host = el('div', {}), running = false;
	var LOAD_LIMIT = 40000;

	function clean(list) {
		return (list || []).map(function (e) { return String(e).replace(/\d+/g, '#'); }).filter(function (e, i, a) { return a.indexOf(e) === i; });
	}

	/* What got worse. Problems stop or undo a rule. Notes are only worth knowing, because one load is noisy. */
	var TRACKER_HOSTS = /^https?:\/\/([^\/]+\.)?(googletagmanager\.com|google-analytics\.com|doubleclick\.net|connect\.facebook\.net|clarity\.ms|hotjar\.com|analytics\.tiktok\.com|snap\.licdn\.com|rybbit\.io|plausible\.io)\//i;

	function compare(b, a) {
		var problems = [], notes = [], seen = clean(b.errors), seenFiles = b.failed || [];
		clean(a.errors).forEach(function (e) { if (seen.indexOf(e) < 0) { problems.push('New script error: ' + e); } });
		(a.failed || []).forEach(function (f) {
			if (seenFiles.indexOf(f) >= 0) { return; }
			// Ad and tracker blockers in the tester's own browser stop these. Visitors without one get them.
			if (TRACKER_HOSTS.test(f)) { notes.push('A tracker\'s file did not load: ' + f + '. A browser extension that blocks trackers, such as an ad blocker, usually causes this. To be sure, test again in a private window with extensions off.'); return; }
			problems.push('A file failed to load: ' + f);
		});
		if (a.forms < b.forms) { problems.push('A form disappeared (' + b.forms + ' before, ' + a.forms + ' after).'); }
		if (a.broken > b.broken) { problems.push((a.broken - b.broken) + ' more broken image(s).'); }
		if (a.stuck_css > 0) { problems.push(a.stuck_css + ' stylesheet(s) never finished loading.'); }
		if (a.pending_js > 0) { problems.push(a.pending_js + ' delayed script(s) did not start.'); }
		if (b.text > 500 && a.text < b.text * 0.8) { problems.push('The page lost more than 20% of its text.'); }
		if (b.height > 500 && (a.height < b.height * 0.75 || a.height > b.height * 1.25)) { problems.push('The page height changed by more than 25%.'); }
		if (!b.painted || !a.painted) {
			notes.push('Layout and timing were not compared, because this tab was not in view for both loads.');
			return { problems: problems, notes: notes };
		}
		if (a.cls > b.cls + 0.1) { problems.push('Layout shift got worse (' + b.cls + ' to ' + a.cls + ').'); }
		if (b.lcp && a.lcp > b.lcp * 1.5 && a.lcp - b.lcp > 1000) { problems.push('The main content appeared much later (' + b.lcp + ' ms to ' + a.lcp + ' ms).'); }
		if (b.lcp && a.lcp > b.lcp + 300 && problems.join().indexOf('main content') < 0) { notes.push('The main content appeared a little later in this one test.'); }
		if (a.cls > b.cls + 0.02 && a.cls <= b.cls + 0.1) { notes.push('Layout shift rose slightly.'); }
		return { problems: problems, notes: notes };
	}

	function stage() {
		var labels = { before: el('b', {}, 'Without'), after: el('b', {}, 'With') };
		var frames = {};
		['before', 'after'].forEach(function (k) {
			// No allow-forms or top navigation, so a click here can't send a form or leave the admin.
			frames[k] = el('iframe', { sandbox: 'allow-scripts allow-same-origin', title: k, class: 'preview-frame' });
		});
		var node = el('div', { class: 'preview-stage' }, ['before', 'after'].map(function (k) {
			return el('div', { class: 'preview-col' }, [el('div', { class: 'preview-label' }, labels[k]), frames[k]]);
		}));
		return { node: node, frames: frames, labels: labels };
	}

	/* One retry, because one stalled load shouldn't count as a verdict on the page. */
	function measure(frame, url) {
		return measureOnce(frame, url).then(function (data) {
			return data || measureOnce(frame, url + '1');
		});
	}

	function measureOnce(frame, url) {
		return new Promise(function (resolve) {
			var done = false;
			var load = new URL(url).searchParams.get('ssc_r');
			function finish(data) {
				if (done) { return; }
				done = true;
				window.removeEventListener('message', on);
				clearTimeout(timer);
				resolve(data);
			}
			function on(e) {
				if (e.origin === location.origin && e.source === frame.contentWindow && e.data && e.data.ssc === 'probe' && e.data.load === load) { finish(e.data.data); }
			}
			var timer = setTimeout(function () { finish(null); }, LOAD_LIMIT);
			window.addEventListener('message', on);
			frame.src = url;
		});
	}

	function metricRows(b, a) {
		function kb(n) { return Math.round(n / 1024) + ' KB'; }
		function ms(d) { return d.painted && d.lcp ? d.lcp + ' ms' : 'Not measured'; }
		function shift(d) { return d.painted ? d.cls : 'Not measured'; }
		return [
			['Main content appears (LCP)', ms(b), ms(a)],
			['Layout shift (CLS)', shift(b), shift(a)],
			['Files that block first paint', b.blocking, a.blocking],
			['Requests', b.requests, a.requests],
			['Files, compressed size', kb(b.bytes), kb(a.bytes)],
			['Script errors', b.errors.length, a.errors.length],
			['Forms', b.forms, a.forms]
		].map(function (r) {
			return el('tr', {}, [el('td', {}, r[0]), el('td', { class: 'num' }, r[1]), el('td', { class: 'num' }, r[2])]);
		});
	}

	function finishUp(node) {
		running = false;
		host.textContent = '';
		if (node) { host.appendChild(node); host.scrollIntoView({ block: 'start' }); }
		if (ui.speedReload) { ui.speedReload(); }
		if (ui.speedCheck) { ui.speedCheck.refresh(); }
	}

	function removeCreated(opts) {
		return (opts.created || []).reduce(function (p, id) {
			return p.then(function () { return api('speed/delete', 'POST', { id: id }); });
		}, Promise.resolve());
	}

	/* Loads each page without and with the rules, chosen page last, so it is the one left on screen. */
	function measureAll(opts, s, status, prefix) {
		var results = [], pages = opts.pages, chain = Promise.resolve();
		pages.forEach(function (url, i) {
			chain = chain.then(function () {
				var path = url.replace(location.origin, '');
				return api('speed/preview', 'POST', { url: url, ids: opts.ids, device: opts.device }).then(function (links) {
					status.textContent = (prefix ? prefix + '. ' : '') + 'Page ' + (i + 1) + ' of ' + pages.length + ', without the change: ' + path + '. Keep this tab in view.';
					return measure(s.frames.before, links.before).then(function (before) {
						status.textContent = (prefix ? prefix + '. ' : '') + 'Page ' + (i + 1) + ' of ' + pages.length + ', with the change: ' + path;
						return measure(s.frames.after, links.after).then(function (after) {
							results.push({ url: url, path: path, before: before, after: after, links: links, diff: before && after ? compare(before, after) : null });
						});
					});
				});
			});
		});
		return chain.then(function () { return results; });
	}

	function problemsOf(results) {
		var problems = [];
		results.filter(function (r) { return r.diff; }).forEach(function (r) { r.diff.problems.forEach(function (p) { problems.push(r.path + ': ' + p); }); });
		return problems;
	}

	/* ---------- Reports: what went wrong is kept, so it isn't lost when this page closes ---------- */

	function metricsOf(results) {
		return results.map(function (r) { return { path: r.path, before: r.before || {}, after: r.after || {} }; });
	}

	/* Saves or updates a report. A report that can't be saved never stops the test itself. */
	function report(opts, outcome, extra) {
		var body = Object.assign({ outcome: outcome }, extra || {});
		if (opts.reportId) { body.id = opts.reportId; } else { Object.assign(body, { ids: opts.ids, rules: opts.rules || [], label: opts.label, device: opts.device || '' }); }
		return api('speed/report', 'POST', body).then(function (d) {
			opts.reportId = d.id;
			if (ui.onReport) { ui.onReport(d.count); }
		}).catch(function () {});
	}

	/* Each test page, chosen one last, so it is the one left on screen for comparing. */
	function test(opts) {
		if (running) { return Promise.resolve(); }
		running = true;
		var s = stage(), status = el('p', {}, 'Starting…');
		host.textContent = '';
		host.appendChild(el('div', { class: 'card' }, [
			el('h2', {}, 'Testing: ' + opts.label),
			el('p', { class: 'muted' }, 'Pages load here with and without the change' + (opts.device ? ', as a ' + opts.device : '') + '. Your visitors see nothing yet.'),
			status,
			s.node
		]));
		host.scrollIntoView({ block: 'start' });
		return measureAll(opts, s, status).then(function (results) {
			var measured = results.filter(function (r) { return r.diff; });
			var problems = problemsOf(results);
			var unmeasured = results.length - measured.length;
			if (opts.auto && !problems.length && !unmeasured) { return apply(opts, results, s, status); }
			var notes = [];
			measured.forEach(function (r) { r.diff.notes.forEach(function (n) { notes.push(r.path + ': ' + n); }); });
			if (problems.length) { report(opts, 'problems_found', { problems: problems, notes: notes, pages: metricsOf(results) }); }
			review(opts, results, s, problems, unmeasured);
		}).catch(function (e) { fail(opts, e.message); });
	}

	function fail(opts, message) {
		report(opts, 'stopped', { problems: ['The test stopped: ' + message] });
		removeCreated(opts).catch(function () {}).then(function () {
			finishUp(el('div', { class: 'card' }, [el('h2', {}, 'Test stopped'), box('bad', message), el('p', { class: 'muted' }, 'Nothing was changed for your visitors.')]));
		});
	}

	function review(opts, results, s, problems, unmeasured) {
		var last = results[results.length - 1];
		var notes = [];
		results.forEach(function (r) { if (r.diff) { r.diff.notes.forEach(function (n) { notes.push(r.path + ': ' + n); }); } });
		var parts = [
			el('h2', {}, 'Compare: ' + opts.label),
			problems.length ? box('bad', [el('b', {}, 'This change looks harmful, so it is better left off.'), el('ul', { class: 'list' }, problems.slice(0, 15).map(function (p) { return el('li', {}, p); }))])
				: unmeasured ? box('', 'Some pages did not report back in time, so they were not compared. A slow page or a security setting that blocks frames can cause this. Check them yourself before turning this on.')
				: box('good', 'No problems found on ' + results.length + ' page(s). Look at both versions below, then decide.'),
			notes.length ? el('ul', { class: 'list muted' }, notes.slice(0, 6).map(function (n) { return el('li', {}, n); })) : null
		];
		if (last.diff) {
			parts.push(el('div', { class: 'scroll section' }, el('table', { class: 'widefat striped data' }, [
				el('thead', {}, el('tr', {}, [el('th', {}, last.path), el('th', { class: 'num' }, 'Without'), el('th', { class: 'num' }, 'With')])),
				el('tbody', {}, metricRows(last.before, last.after))
			])));
			parts.push(el('p', { class: 'muted' }, 'One load on this computer, at phone width. Use these to compare the two versions, not as real-world speed.'));
		}
		var rule = (opts.rules || [])[0];
		var parts_key = rule && (opts.rules || []).length === 1 ? splittable(rule) : null;
		parts.push(el('div', { class: 'toolbar' }, [
			el('button', { class: problems.length ? 'button' : 'button button-primary', on: { click: function () {
				if (problems.length) { report(opts, 'turned_on_anyway'); }
				apply(opts, results, s);
			} } }, problems.length ? 'Turn on anyway' : 'Turn on'),
			el('button', { class: problems.length ? 'button button-primary' : 'button', on: { click: function () {
				if (problems.length) { report(opts, 'left_off'); }
				removeCreated(opts).catch(function () {}).then(function () { finishUp(null); });
			} } }, 'Leave it off'),
			problems.length && parts_key ? el('button', { class: 'button', on: { click: function () {
				report(opts, 'left_off');
				removeCreated(opts).catch(function () {}).then(function () {
					running = false;
					findCulprit(rule, { pages: opts.pages, device: opts.device, reportId: opts.reportId });
				});
			} } }, 'Find which ' + PART_WORDS[parts_key][0] + ' causes it') : null,
			el('a', { href: last.links.before, target: '_blank', rel: 'noopener' }, 'Open "without" in a new tab'),
			el('a', { href: last.links.after, target: '_blank', rel: 'noopener' }, 'Open "with" in a new tab')
		]));
		host.textContent = '';
		host.appendChild(el('div', { class: 'card' }, parts.concat([s.node])));
		host.scrollIntoView({ block: 'start' });
	}

	/* Goes live as a trial. It stays only if the real pages still pass; otherwise it undoes itself. */
	function apply(opts, results, s, status) {
		if (!status) {
			status = el('p', {}, '');
			host.textContent = '';
			host.appendChild(el('div', { class: 'card' }, [el('h2', {}, 'Applying: ' + opts.label), status, s.node]));
		}
		status.textContent = 'Turning it on and checking the server still returns the page…';
		var measured = results.filter(function (r) { return r.diff; });
		return api('speed/trial', 'POST', { ids: opts.ids, url: results[results.length - 1].url }).then(function (t) {
			if (t.problems && t.problems.length) { return undone(opts, t.problems); }
			var problems = [], chain = Promise.resolve();
			measured.forEach(function (r, i) {
				chain = chain.then(function () {
					status.textContent = 'Checking the live page ' + (i + 1) + ' of ' + measured.length + ': ' + r.path;
					return api('speed/preview', 'POST', { url: r.url, ids: opts.ids, device: opts.device }).then(function (links) {
						return measure(s.frames.after, links.live);
					}).then(function (live) {
						if (!live) { problems.push(r.path + ': the live page could not be measured.'); return; }
						compare(r.before, live).problems.forEach(function (p) { problems.push(r.path + ': ' + p); });
					});
				});
			});
			return chain.then(function () {
				if (problems.length) {
					return api('speed/undo', 'POST').then(function () { return undone(opts, problems); });
				}
				return api('speed/keep', 'POST').then(function () {
					finishUp(el('div', { class: 'card' }, [el('h2', {}, 'Done'), box('good', 'Turned on: ' + opts.label + '. ' + measured.length + ' live page(s) passed the check. Please still try your forms, because a form can\'t be sent during this test.')]));
				});
			});
		}).catch(function (e) {
			// Trial or not, a failure here must not leave an unchecked change live.
			report(opts, 'stopped', opts.reportId ? {} : { problems: ['The test stopped: ' + e.message] });
			api('speed/undo', 'POST').catch(function () {}).then(function () {
				finishUp(el('div', { class: 'card' }, [el('h2', {}, 'Stopped'), box('bad', e.message), el('p', { class: 'muted' }, 'The change was undone.')]));
			});
		});
	}

	function undone(opts, problems) {
		report(opts, 'undone_automatically', opts.reportId ? {} : { problems: problems });
		finishUp(el('div', { class: 'card' }, [
			el('h2', {}, 'Undone automatically'),
			box('bad', [el('b', {}, 'Turned off again: ' + opts.label + '. Here is why:'), el('ul', { class: 'list' }, problems.slice(0, 15).map(function (p) { return el('li', {}, p); }))])
		]));
	}

	/* Adds rules (off), then tests them. Rules made here are removed again if they aren't kept. */
	function tryRules(rules, opts) {
		if (running) { return Promise.resolve(); }
		return api('speed/import', 'POST', { rules: rules }).then(function (d) {
			if (ui.onRulesAdded) { ui.onRulesAdded(d.ids); }
			return test({ ids: d.ids, created: d.created, rules: rules, label: opts.label, auto: opts.auto, pages: opts.pages });
		});
	}

	/* ---------- Which part of a rule causes a problem: each part is tried alone ---------- */

	var SPLIT = { defer_style: 'handles', delay_script: 'handles', defer_script: 'handles', unload_asset: 'handles', preload_font: 'files', preconnect: 'origins', delay_tracking: 'trackers', video_facade: 'providers' };
	var PART_WORDS = { handles: ['file', 'files'], files: ['font', 'fonts'], origins: ['site', 'sites'], trackers: ['tracker', 'trackers'], providers: ['embed type', 'embed types'] };
	var VIEW_ONLY = ['id', 'enabled', 'what', 'problem', 'where_text', 'where_note', 'failed'];

	/* The field that holds a rule's parts, when it has more than one, or null. */
	function splittable(rule) {
		var key = SPLIT[rule.type];
		return key && rule[key] && rule[key].length > 1 ? key : null;
	}

	function bare(rule) {
		var out = {};
		Object.keys(rule).forEach(function (k) { if (VIEW_ONLY.indexOf(k) < 0) { out[k] = rule[k]; } });
		return out;
	}

	/*
	 * Tries each part of a rule on its own, on the same pages, and keeps nothing. Then it says which parts
	 * cause problems and offers a rule with only the parts that don't.
	 */
	function findCulprit(rule, opts) {
		var key = splittable(rule);
		if (running || !key) { return Promise.resolve(); }
		running = true;
		var words = PART_WORDS[key], parts = rule[key].slice(), found = [], s = stage(), status = el('p', {}, 'Starting…');
		host.textContent = '';
		host.appendChild(el('div', { class: 'card' }, [
			el('h2', {}, 'Finding which ' + words[0] + ' causes it'),
			el('p', { class: 'muted' }, 'Each of the ' + parts.length + ' ' + words[1] + ' in "' + rule.label + '" is tried on its own. Nothing changes for visitors, and nothing is kept.'),
			status,
			s.node
		]));
		host.scrollIntoView({ block: 'start' });
		var chain = Promise.resolve();
		parts.forEach(function (part, i) {
			chain = chain.then(function () {
				var one = bare(rule);
				one[key] = [part];
				one.enabled = false;
				one.label = rule.label + ': only ' + part;
				return api('speed/import', 'POST', { rules: [one] }).then(function (d) {
					return measureAll({ ids: d.ids, pages: opts.pages, device: opts.device }, s, status, words[0].charAt(0).toUpperCase() + words[0].slice(1) + ' ' + (i + 1) + ' of ' + parts.length + ' (' + part + ')').then(function (results) {
						found.push({ target: part, problems: problemsOf(results), unmeasured: results.some(function (r) { return !r.diff; }) });
						return removeCreated({ created: d.created });
					});
				});
			});
		});
		return chain.then(function () {
			var bad = found.filter(function (f) { return f.problems.length; });
			var safe = found.filter(function (f) { return !f.problems.length && !f.unmeasured; });
			if (opts.reportId) { report({ reportId: opts.reportId }, null, { culprits: found }); }
			var list = el('ul', { class: 'list' }, found.map(function (f) {
				return el('li', {}, [el('b', {}, f.target + ': '), f.problems.length ? f.problems.slice(0, 2).join(' ') : f.unmeasured ? 'not measured; check it yourself.' : 'no problems on its own.']);
			}));
			var next;
			if (bad.length && safe.length) {
				var keep = bare(rule);
				keep[key] = safe.map(function (f) { return f.target; });
				keep.enabled = false;
				keep.label = rule.label + ' (without ' + bad.map(function (f) { return f.target; }).join(', ') + ')';
				next = [
					box('good', [el('b', {}, 'Found it. '), bad.map(function (f) { return f.target; }).join(', ') + ' cause' + (bad.length === 1 ? 's' : '') + ' the problem. The other ' + safe.length + ' ' + (safe.length === 1 ? words[0] : words[1]) + ' passed on ' + (safe.length === 1 ? 'its' : 'their') + ' own.']),
					el('div', { class: 'toolbar' }, el('button', { type: 'button', class: 'button button-primary', on: { click: function () {
						tryRules([keep], { label: keep.label, auto: false, pages: opts.pages });
					} } }, 'Test a rule with the ' + safe.length + ' safe ' + (safe.length === 1 ? words[0] : words[1])))
				];
			} else if (bad.length) {
				next = [box('bad', [el('b', {}, 'Every ' + words[0] + ' causes a problem on its own. '), 'This rule is better left off on this site.'])];
			} else {
				next = [box('', [el('b', {}, 'Each ' + words[0] + ' is fine on its own. '), 'The problem only comes from them together, or the earlier test was unlucky. Try the rule again, or leave it off.'])];
			}
			finishUp(el('div', { class: 'card' }, [el('h2', {}, 'Which ' + words[0] + ' causes it'), list].concat(next)));
		}).catch(function (e) {
			finishUp(el('div', { class: 'card' }, [el('h2', {}, 'Stopped'), box('bad', e.message), el('p', { class: 'muted' }, 'Nothing was changed for your visitors.')]));
		});
	}

	ui.speedTry = { compare: compare, host: host, test: test, tryRules: tryRules, findCulprit: findCulprit, splittable: splittable, isRunning: function () { return running; } };
}());
