/* Safe Site Cleaner admin screen. All page and file names go in as text nodes, never as HTML. */
(function () {
	'use strict';
	var app = document.getElementById('ssc-app');
	var state = { report: null, selected: {}, status: null };

	function el(tag, attrs, kids) {
		var e = document.createElement(tag);
		Object.keys(attrs || {}).forEach(function (k) {
			if (attrs[k] === null || attrs[k] === undefined) { return; }
			if (k === 'on') { Object.keys(attrs.on).forEach(function (ev) { e.addEventListener(ev, attrs.on[ev]); }); }
			else if (k === 'class') { e.className = attrs[k]; }
			else if (k === 'checked' || k === 'disabled' || k === 'open') { e[k] = !!attrs[k]; }
			else { e.setAttribute(k, attrs[k]); }
		});
		[].concat(kids === undefined ? [] : kids).forEach(function (c) {
			if (c === null || c === false) { return; }
			e.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
		});
		return e;
	}

	function size(b) {
		b = +b || 0;
		if (b < 1024) { return b + ' B'; }
		var u = ['KB', 'MB', 'GB', 'TB'], i = -1;
		do { b /= 1024; i++; } while (b >= 1024 && i < u.length - 1);
		return b.toFixed(b < 10 ? 1 : 0) + ' ' + u[i];
	}

	function api(path, method, body) {
		return fetch(SSC.root + path, {
			method: method || 'GET',
			credentials: 'same-origin',
			headers: { 'X-WP-Nonce': SSC.nonce, 'Content-Type': 'application/json' },
			body: body ? JSON.stringify(body) : undefined
		}).then(function (r) {
			return r.json().then(function (j) {
				if (!r.ok) { throw new Error(j && j.message ? j.message : 'Request failed (' + r.status + ')'); }
				return j;
			});
		});
	}

	function show() {
		app.textContent = '';
		[].slice.call(arguments).forEach(function (n) { if (n) { app.appendChild(n); } });
	}

	/* Line icons on a 24px grid, built as DOM nodes from fixed path data. C is a circle, R a rounded box. */
	var ICONS = {
		info: ['M12 16v-5', 'M12 8h.01', 'C12 12 10'],
		check: ['M8 12.5l2.7 2.7L16 9.8', 'C12 12 10'],
		alert: ['M12 4L2.5 20h19z', 'M12 10v4', 'M12 17.2h.01'],
		lock: ['R5 11 14 10 2', 'M8 11V7a4 4 0 0 1 8 0v4'],
		pulse: ['M3 12h4l3-8 4 16 3-8h4'],
		search: ['C11 11 7', 'M20.5 20.5l-4.6-4.6'],
		left: ['M15 18l-6-6 6-6'],
		right: ['M9 18l6-6-6-6'],
		font: ['M4 20L10 4h1l6 16', 'M6.5 14h8', 'M17 11h4v9'],
		image: ['R3 4 18 16 2', 'C9 9.5 1.5', 'M21 16l-5-5L6 20'],
		code: ['M8 7l-5 5 5 5', 'M16 7l5 5-5 5', 'M13.5 4l-3 16'],
		play: ['R3 5 18 14 3', 'M10 9.5v5l4.5-2.5z'],
		puzzle: ['M9 4h3a2 2 0 1 1 4 0h3v5a2 2 0 1 1 0 4v6h-6a2 2 0 1 0-4 0H4v-6a2 2 0 1 0 0-4V4z'],
		spark: ['M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7-4.7-1.8 4.7-1.8z', 'M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8z'],
		gauge: ['M12 14l4-4', 'M3.3 19a10 10 0 1 1 17.4 0'],
		share: ['M12 3v12', 'M7 8l5-5 5 5', 'M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4'],
		globe: ['C12 12 9', 'M3 12h18', 'M12 3c2.5 2.7 3.7 5.7 3.7 9s-1.2 6.3-3.7 9c-2.5-2.7-3.7-5.7-3.7-9S9.5 5.7 12 3z'],
		flask: ['M9 3h6', 'M10 3v6l-5.5 9.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3', 'M7.5 15h9'],
		list: ['M9 6h11', 'M9 12h11', 'M9 18h11', 'M4.5 6h.01', 'M4.5 12h.01', 'M4.5 18h.01'],
		clock: ['C12 12 9', 'M12 7.5V12l3 2'],
		book: ['M5 5a2 2 0 0 1 2-2h12v15H7a2 2 0 0 0-2 2z', 'M5 20V5', 'M9 7h6', 'M9 10.5h4']
	};
	function icon(name, px) {
		var ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg');
		var attrs = { class: 'ssc-ico', viewBox: '0 0 24 24', width: px || 18, height: px || 18, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' };
		Object.keys(attrs).forEach(function (k) { s.setAttribute(k, attrs[k]); });
		(ICONS[name] || []).forEach(function (d) {
			var n, p = d.slice(1).split(' ');
			if (d[0] === 'C') { n = document.createElementNS(ns, 'circle'); n.setAttribute('cx', p[0]); n.setAttribute('cy', p[1]); n.setAttribute('r', p[2]); }
			else if (d[0] === 'R') { n = document.createElementNS(ns, 'rect'); n.setAttribute('x', p[0]); n.setAttribute('y', p[1]); n.setAttribute('width', p[2]); n.setAttribute('height', p[3]); n.setAttribute('rx', p[4]); }
			else { n = document.createElementNS(ns, 'path'); n.setAttribute('d', d); }
			s.appendChild(n);
		});
		return s;
	}

	/* An unmarked notice is a caution, as it always was. */
	var BOX_ICON = { good: 'check', bad: 'alert', warn: 'alert', info: 'info' };
	function box(kind, kids) {
		kind = kind || 'warn';
		return el('div', { class: 'notice-box ' + kind }, [icon(BOX_ICON[kind] || 'info'), el('div', { class: 'notice-text' }, kids)]);
	}

	/* The header says what visitors get from the plugin. Speed rules change it without a reload. */
	function setStatus(on) {
		var status = document.getElementById('ssc-status'), count = document.getElementById('ssc-count-speed');
		if (count) { count.textContent = String(on); count.hidden = !on; }
		if (!status) { return; }
		status.textContent = '';
		status.className = 'ssc-status' + (on ? ' is-on' : '');
		status.appendChild(icon(on ? 'pulse' : 'lock'));
		status.appendChild(el('span', {}, on ? on + ' speed rule' + (on === 1 ? '' : 's') + ' on for visitors' : 'Visitors see no changes'));
	}
	function fail(err) { show(box('bad', err.message), el('button', { class: 'button', on: { click: load } }, 'Back')); }

	function load() {
		return api('status').then(function (s) {
			state.status = s;
			if (s.active) { return follow(s.active); }
			var latest = s.runs[0];
			if (latest && latest.kind === 'scan' && latest.status === 'done' && !latest.touched) { return openReport(latest.id); }
			home();
		}).catch(fail);
	}

	function history() {
		var runs = (state.status ? state.status.runs : []).filter(function (r) { return r.touched; });
		if (!runs.length) { return null; }
		var words = { applied: 'Cleaned and verified', rolled_back: 'Rolled back automatically', restored: 'Restored', stopped: 'Stopped' };
		return el('div', { class: 'card' }, [
			el('h2', {}, 'Past cleanups'),
			el('div', { class: 'scroll' }, el('table', { class: 'widefat striped history' }, [
				el('thead', {}, el('tr', {}, [el('th', {}, 'Date'), el('th', {}, 'Result'), el('th', {}, 'In quarantine'), el('th', {}, 'DB backup'), el('th', {}, '')])),
				el('tbody', {}, runs.map(function (r) {
					return el('tr', {}, [
						el('td', {}, new Date((r.applied || r.created) * 1000).toLocaleString()),
						el('td', {}, (words[r.outcome] || r.outcome) + (r.purged ? ' (quarantine deleted)' : '')),
						el('td', {}, size(r.quarantine_bytes)),
						el('td', {}, r.backup_bytes ? size(r.backup_bytes) : '—'),
						el('td', {}, r.outcome === 'applied' && !r.purged ? el('button', { class: 'button', on: { click: function () { manage(r); } } }, 'Restore or delete…') : '')
					]);
				}))
			]))
		]);
	}

	function home() {
		var keep = el('input', { type: 'number', min: 1, max: 50, value: 3, style: 'width:60px' });
		var warn = state.status && state.status.web_root ? box('', 'Backups are stored inside the web folder because the host allows nothing else. The folder has a random name and access rules, but on some servers those rules are ignored. Delete backups when you are done.') : null;
		show(
			el('div', { class: 'card' }, [
				el('h2', {}, 'Find what your site no longer uses'),
				el('p', { class: 'muted' }, 'The scan reads your database, your active code and your real pages. It changes nothing, and you choose what to clean afterwards.'),
				warn,
				el('div', { class: 'toolbar' }, [
					el('label', {}, ['Keep ', keep, ' revisions per post ']),
					el('button', { class: 'button button-primary', on: { click: function () {
						api('scan', 'POST', { keep: +keep.value || 3 }).then(function (v) { follow(v.id); }).catch(fail);
					} } }, 'Scan site')
				])
			]),
			history()
		);
	}

	function follow(run) {
		var bar = el('i', { style: 'width:2%' }), label = el('p', {}, 'Starting…'), sub = el('p', { class: 'muted' }, '');
		var note = el('p', { class: 'muted' }, 'You can leave this page open. If it closes, come back and the job will continue from where it stopped.');
		show(el('div', { class: 'card' }, [el('h2', {}, 'Working…'), label, el('div', { class: 'bar' }, bar), sub, note]));
		function step() {
			return api('tick', 'POST', { run: run }).then(function (v) {
				bar.style.width = Math.max(2, Math.round(((v.step + (v.status === 'running' ? 0.3 : 1)) / v.total) * 100)) + '%';
				label.textContent = (v.kind === 'restore' && v.reason === 'auto' ? 'Rolling back: ' : '') + v.label;
				sub.textContent = v.sub || '';
				if (v.status === 'running') { return step(); }
				if (v.kind === 'scan' && v.status === 'done') { return openReport(run); }
				return result(v);
			});
		}
		return step().catch(fail);
	}

	function openReport(run) {
		return api('report?run=' + encodeURIComponent(run)).then(function (r) {
			state.report = r;
			state.selected = {};
			review();
		}).catch(fail);
	}

	function review() {
		var r = state.report, run = r.run, items = r.scan.items, stats = run.stats || {};
		var groups = {}, order = [];
		items.forEach(function (it) {
			if (!groups[it.group]) { groups[it.group] = []; order.push(it.group); }
			groups[it.group].push(it);
		});
		var sum = el('div', { class: 'sum' }), go = el('button', { class: 'button button-primary', on: { click: confirmApply } }, 'Clean selected…');
		var checks = [];

		function refresh() {
			var n = 0, b = 0, rv = 0;
			items.forEach(function (it) {
				if (state.selected[it.id]) { n++; b += it.bytes || 0; if (it.risk === 'review') { rv++; } }
			});
			sum.textContent = n ? n + ' selected, ' + size(b) + (rv ? ', including ' + rv + ' to review' : '') : 'Nothing selected. Nothing changes until you choose.';
			go.disabled = !n || !run.can_verify;
			checks.forEach(function (c) { c.el.checked = !!state.selected[c.id]; });
		}

		var cards = order.map(function (g) {
			var list = groups[g], total = list.reduce(function (a, i) { return a + (i.bytes || 0); }, 0);
			var rows = el('div', { class: 'rows' });
			var open = false;
			var det = el('details', { class: 'group', on: { toggle: function () {
				if (open || !det.open) { return; }
				open = true;
				list.slice(0, 500).forEach(function (it) {
					var c = el('input', { type: 'checkbox', checked: state.selected[it.id], on: { change: function (e) { state.selected[it.id] = e.target.checked; refresh(); } } });
					checks.push({ id: it.id, el: c });
					rows.appendChild(el('label', { class: 'row' }, [c,
						el('span', {}, [el('span', { class: 'label' }, it.label), ' ', el('span', { class: 'pill ' + it.risk }, it.risk === 'low' ? 'low risk' : 'review'), el('div', { class: 'why' }, it.why)]),
						el('span', { class: 'size muted' }, it.bytes ? size(it.bytes) : '')]));
				});
				if (list.length > 500) { rows.appendChild(el('div', { class: 'row muted' }, ['', 'Showing 500 of ' + list.length + '. "Select all" includes the rest.', ''])); }
			} } }, [
				el('summary', {}, [el('span', { class: 'name' }, g + ' (' + list.length + ')'), el('span', { class: 'muted' }, total ? size(total) : '')]),
				rows
			]);
			var all = el('a', { href: '#', on: { click: function (e) {
				e.preventDefault();
				var on = !list.every(function (i) { return state.selected[i.id]; });
				list.forEach(function (i) { state.selected[i.id] = on; });
				refresh();
			} } }, 'Select all or none');
			det.firstChild.appendChild(all);
			return det;
		});

		var kept = {};
		r.scan.kept.forEach(function (k) { (kept[k.group] = kept[k.group] || []).push(k); });
		var keptCards = Object.keys(kept).map(function (g) {
			return el('details', { class: 'group kept' }, [
				el('summary', {}, el('span', { class: 'name' }, g + ' (' + kept[g].length + ')')),
				el('div', { class: 'rows' }, kept[g].slice(0, 300).map(function (k) {
					return el('div', { class: 'row' }, el('span', {}, [el('span', { class: 'label' }, k.label), el('div', { class: 'why' }, k.why)]));
				}))
			]);
		});

		var broken = stats.broken || [];
		var totalBytes = items.reduce(function (a, i) { return a + (i.bytes || 0); }, 0);
		show(
			el('div', { class: 'card' }, [
				el('h2', {}, 'Scan results'),
				el('div', { class: 'stats' }, [
					el('div', { class: 'stat' }, [el('b', {}, size(totalBytes)), 'could be cleaned']),
					el('div', { class: 'stat' }, [el('b', {}, stats.pages_ok + ' / ' + stats.pages), 'pages load']),
					el('div', { class: 'stat' }, [el('b', {}, stats.assets), 'files checked']),
					el('div', { class: 'stat' }, [el('b', {}, broken.length), 'already broken'])
				]),
				!run.can_verify ? box('bad', 'This server could not load its own home page. Cleaning is disabled because the result could not be checked.') : null,
				broken.length ? el('details', {}, [el('summary', {}, 'See files that were already broken before any cleaning'), el('ul', { class: 'list' }, broken.slice(0, 100).map(function (b) { return el('li', {}, b.path + ' (' + b.code + ')'); }))]) : null,
				el('div', { class: 'toolbar' }, [
					el('button', { class: 'button', on: { click: function () { items.forEach(function (i) { state.selected[i.id] = i.risk === 'low'; }); refresh(); } } }, 'Select all low-risk'),
					el('button', { class: 'button', on: { click: function () { state.selected = {}; refresh(); } } }, 'Clear'),
					el('button', { class: 'button', on: { click: function () { api('scan', 'POST', { keep: 3 }).then(function (v) { follow(v.id); }).catch(fail); } } }, 'Scan again')
				])
			]),
			el('div', {}, cards.length ? cards : el('p', {}, 'Nothing to clean.')),
			el('div', { class: 'card' }, [el('h2', {}, 'Kept on purpose'), el('p', { class: 'muted' }, 'These looked unused at first but something points to them, or they are off limits.'), el('div', {}, keptCards)]),
			history(),
			el('div', { class: 'sticky' }, [sum, go])
		);
		refresh();
	}

	function confirmApply() {
		var ids = Object.keys(state.selected).filter(function (k) { return state.selected[k]; });
		var picked = state.report.scan.items.filter(function (i) { return state.selected[i.id]; });
		var review = picked.filter(function (i) { return i.risk === 'review'; });
		show(el('div', { class: 'card' }, [
			el('h2', {}, 'Before anything changes'),
			el('p', {}, 'Selected: ' + ids.length + ' item(s), ' + size(picked.reduce(function (a, i) { return a + (i.bytes || 0); }, 0)) + '.'),
			el('ul', { class: 'list' }, [
				el('li', {}, 'The database is backed up, and the backup is test-restored before it is relied on.'),
				el('li', {}, 'Files move to quarantine. Nothing is deleted.'),
				el('li', {}, 'Every page is checked again afterwards. If anything got worse, everything is rolled back automatically.')
			]),
			review.length ? box('', [el('b', {}, review.length + ' item(s) need your judgement:'), el('ul', { class: 'list' }, review.slice(0, 30).map(function (i) { return el('li', {}, i.label + ': ' + i.why); }))]) : null,
			el('p', { class: 'muted' }, 'Checks cover public pages and the admin Plugins screen. They cannot test form submissions, emails, or pages that need a login, so please try those yourself.'),
			el('div', { class: 'toolbar' }, [
				el('button', { class: 'button button-primary', on: { click: function () {
					api('apply', 'POST', { run: state.report.run.id, ids: ids }).then(function (v) { follow(v.id); }).catch(fail);
				} } }, 'Back up and clean'),
				el('button', { class: 'button', on: { click: review_back } }, 'Go back')
			])
		]));
	}
	function review_back() { review(); }

	/* What the cleanup did for speed. Says so plainly when the answer is nothing visible. */
	function gain(b, a) {
		if (!b || !a) { return null; }
		var rows = [];
		function row(name, from, to) { rows.push(el('tr', {}, [el('td', {}, name), el('td', { class: 'num' }, from), el('td', { class: 'num' }, to)])); }
		if (b.score !== undefined && a.score !== undefined) { row('Google mobile score', b.score, a.score); }
		if (b.bytes !== undefined && a.bytes !== undefined) {
			row('Home page size', size(b.bytes), size(a.bytes));
			row('Home page files', b.files, a.files);
			row('Files that block first paint', b.blocking, a.blocking);
		}
		row('Settings loaded on every page', size(b.autoload_bytes), size(a.autoload_bytes));
		var lighter = (b.bytes || 0) - (a.bytes || 0) >= 1024 || (b.files || 0) > (a.files || 0);
		var quicker = b.autoload_bytes - a.autoload_bytes >= 1024;
		return el('div', { class: 'section' }, [
			el('h3', {}, 'Effect on speed'),
			el('p', {}, lighter ? 'The home page got lighter.' : quicker ? 'Every page now loads fewer settings from the database.' : 'The home page loads the same as before. Unused items often don\'t load on pages at all, so this cleanup mainly freed space.'),
			el('div', { class: 'scroll' }, el('table', { class: 'widefat striped data' }, [
				el('thead', {}, el('tr', {}, [el('th', {}, ''), el('th', { class: 'num' }, 'Before'), el('th', { class: 'num' }, 'After')])),
				el('tbody', {}, rows)
			])),
			b.score !== undefined && a.score !== undefined ? el('p', { class: 'muted' }, 'Google scores move a few points between tests even when nothing changes.') : null
		]);
	}

	function result(v) {
		var head;
		if (v.outcome === 'applied') {
			var after = v.stats_after || {};
			head = box('good', [el('b', {}, 'Cleaned and verified. '), size(after.moved_bytes) + ' moved to quarantine, ' + (after.repaired || 0) + ' repaired. ' + after.pages + ' pages and ' + after.assets + ' files match or improve on the earlier check.']);
		} else if (v.outcome === 'rolled_back') {
			head = box('bad', [el('b', {}, 'Problems were found, so everything was put back. '), (v.restore_problems || []).length ? 'Some differences remain, listed below.' : 'Your pages and files match the earlier check.', el('p', {}, 'What triggered it' + (v.problems.length > 20 ? ' (first 20 of ' + v.problems.length + ')' : '') + ':'), el('ul', { class: 'list' }, v.problems.slice(0, 20).map(function (p) { return el('li', {}, p); }))]);
		} else if (v.outcome === 'restored') {
			head = box('good', 'Restored.');
		} else {
			head = box('bad', [el('b', {}, 'Stopped. '), v.error || 'The job did not finish.', v.touched ? '' : ' Nothing was changed.']);
		}
		var rest = (v.restore_problems || []).length ? box('', [el('b', {}, 'Differences after restore:'), el('ul', { class: 'list' }, v.restore_problems.slice(0, 20).map(function (p) { return el('li', {}, p); }))]) : null;
		api('status').then(function (s) {
			state.status = s;
			show(
				el('div', { class: 'card' }, [el('h2', {}, 'Result'), head, rest,
					v.outcome === 'applied' ? gain(v.speed_before, v.speed_after) : null,
					v.outcome === 'applied' ? el('p', {}, 'Now please click through your site: forms, logged-in pages, and the page builder. The quarantine stays until you delete it.') : null,
					v.outcome === 'applied' ? el('p', { class: 'muted' }, v.admin_checked ? 'The admin Plugins screen was also checked.' : 'The admin screen could not be checked automatically, so please open it yourself.') : null,
					el('details', {}, [el('summary', {}, 'Details'), el('ul', { class: 'list' }, v.log.map(function (l) { return el('li', {}, l); }))]),
					el('div', { class: 'toolbar' }, el('button', { class: 'button', on: { click: home } }, 'Done'))
				]),
				history()
			);
		}).catch(fail);
	}

	function manage(r) {
		var kept = el('input', { type: 'checkbox' });
		var phrase = el('input', { type: 'text', class: 'phrase', autocomplete: 'off' });
		var restorePhrase = el('input', { type: 'text', class: 'phrase', autocomplete: 'off' });
		var early = r.cooling_off_left > 0;
		var need = early ? 'DELETE NOW' : 'DELETE';
		show(
			el('div', { class: 'card' }, [
				el('h2', {}, 'Restore'),
				el('p', {}, 'Put every moved file back, and optionally replace the database with the backup. Replacing the database loses any content, orders or form entries added since the cleanup.'),
				el('div', { class: 'toolbar' }, [
					el('button', { class: 'button', on: { click: function () {
						api('restore', 'POST', { run: r.id, with_db: false }).then(function (v) { follow(v.id); }).catch(fail);
					} } }, 'Put files back only')
				]),
				el('div', { class: 'toolbar' }, [
					el('label', {}, ['Type RESTORE to also replace the database: ', restorePhrase]),
					el('button', { class: 'button', on: { click: function () {
						api('restore', 'POST', { run: r.id, with_db: true, phrase: restorePhrase.value }).then(function (v) { follow(v.id); }).catch(fail);
					} } }, 'Restore files and database')
				])
			]),
			r.outcome === 'applied' ? el('div', { class: 'card' }, [
				el('h2', {}, 'Delete permanently'),
				box('bad', 'This cannot be undone. Quarantined files (' + size(r.quarantine_bytes) + ') are gone for good, so make sure the site has been checked first.'),
				early ? el('p', { class: 'muted' }, 'This cleanup is under 24 hours old. Waiting a day gives problems time to show up.') : null,
				el('p', {}, el('label', {}, [kept, ' Also delete the database backup (' + size(r.backup_bytes) + '). Keeping it is recommended.'])),
				el('div', { class: 'toolbar' }, [
					el('label', {}, ['Type ' + need + ': ', phrase]),
					el('button', { class: 'button button-link-delete', on: { click: function () {
						api('purge', 'POST', { run: r.id, phrase: phrase.value, include_backup: kept.checked }).then(function () { return load(); }).catch(fail);
					} } }, 'Delete permanently')
				])
			]) : null,
			el('button', { class: 'button', on: { click: load } }, 'Back')
		);
	}

	/* What's new, on the version badge. Opening it once marks this version as seen for this person. */
	var news = document.getElementById('ssc-whatsnew');
	if (news) {
		news.addEventListener('toggle', function () {
			if (!news.open || !news.hasAttribute('data-unseen')) { return; }
			news.removeAttribute('data-unseen');
			var dot = news.querySelector('.ssc-dot');
			if (dot) { dot.remove(); }
			api('seen-version', 'POST').catch(function () {});
		});
		document.addEventListener('click', function (e) { if (news.open && !news.contains(e.target)) { news.open = false; } });
		document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && news.open) { news.open = false; news.querySelector('summary').focus(); } });
	}

	window.SSCUI = { el: el, api: api, box: box, show: show, icon: icon, setStatus: setStatus, size: size };
	if (SSC.tab === 'clean') { load(); }
}());
