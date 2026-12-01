/* Safe Site Cleaner, Speed tab. Rule names go in as text nodes, never as HTML. */
(function () {
	'use strict';
	var ui = window.SSCUI, el = ui.el, api = ui.api, box = ui.box, show = ui.show, icon = ui.icon;

	var trial = false, trialIds = [], others = [], overlaps = [], types = [];
	var rules = null, loadError = '';
	// What is on screen: the view, the list filter and search, the chosen item and its detail pane.
	var view = /^#(check|share|history)$/.test(location.hash) ? location.hash.slice(1) : 'rules';
	var filter = 'all', query = '', selected = null, pane = 'overview', fixSig = '';
	var viewsHost = el('div', {}), work = el('div', {});

	function fail(err) { render(box('bad', err.message)); }

	function keep(d) {
		trial = d.trial;
		trialIds = d.trial_ids || [];
		others = d.others || [];
		overlaps = d.overlaps || [];
		types = d.types || types;
		setRules(d.rules);
	}

	function setRules(list) {
		rules = list || [];
		loadError = '';
		ui.setStatus(rules.filter(function (r) { return r.enabled; }).length);
	}

	function lines(text) { return text.split(/[\n,]+/).map(function (s) { return s.trim(); }).filter(Boolean); }

	/* Only what was really cleared. Other caches, a CDN or the host's, are the owner's to clear. */
	function cleared(list) {
		return (list && list.length ? 'Cleared: ' + list.join(', ') + '. ' : '') + 'If the site also uses another cache, such as a CDN or your host\'s cache, clear it too, then check the site in a private window.';
	}

	/* ---------- What each kind of rule does, in two columns: without it and with it ---------- */

	var KINDS = {
		preload_font: ['Fonts and images', 'font'],
		preload_image: ['Fonts and images', 'image'],
		eager_first_image: ['Fonts and images', 'image'],
		defer_style: ['Stylesheets and scripts', 'code'],
		delay_script: ['Stylesheets and scripts', 'code'],
		lazy_iframes: ['Videos and embeds', 'play'],
		video_facade: ['Videos and embeds', 'play'],
		video_preload: ['Videos and embeds', 'play'],
		video_poster_only: ['Videos and embeds', 'play'],
		recipe: ['Plugin clean-ups', 'puzzle']
	};
	var GROUPS = ['Fonts and images', 'Stylesheets and scripts', 'Videos and embeds', 'Plugin clean-ups'];

	function kind(type) { return KINDS[type] || ['Other', 'gauge']; }

	function detail(r) {
		if (r.type === 'preload_image') { return r.file + (r.phone_file ? ' (phones: ' + r.phone_file + ')' : ''); }
		if (r.providers) { return r.providers.join(', ') + (r.nocookie && r.providers.indexOf('youtube') >= 0 ? ' (YouTube privacy mode)' : ''); }
		var list = r.files || r.handles;
		if (list) { return list.join(', ') + (r.except_pages && r.except_pages.length ? ' (not on page IDs ' + r.except_pages.join(', ') + ')' : ''); }
		return r.recipe || '';
	}

	function mark(cls, text) { return el('mark', { class: cls }, text); }

	/* Rows of [label, without, with, monospace?]. The changed words are marked, like a diff. */
	function describe(r) {
		var rows = [], targets = r.files || r.handles;
		function list(items) { return items.join('\n'); }
		switch (r.type) {
			case 'preload_font':
				rows.push(['What happens', ['Fonts start downloading ', mark('was', 'after the stylesheet that names them'), '.'], ['Fonts start downloading ', mark('now', 'straight away'), ', so headlines can show sooner.']]);
				rows.push(['Fonts', el('span', { class: 'absent' }, 'Found by the browser later'), list(r.files), true]);
				break;
			case 'preload_image':
				rows.push(['What happens', ['The main image starts ', mark('was', 'after the stylesheets that name it'), '.'], ['The main image starts ', mark('now', 'straight away, at high priority'), '.']]);
				rows.push(['Image', el('span', { class: 'absent' }, 'Found by the browser later'), detail(r), true]);
				break;
			case 'eager_first_image':
				rows.push(['What happens', ['The most important image ', mark('was', 'waits for the lazy-load script'), '.'], ['The most important image ', mark('now', 'loads straight away'), '.']]);
				break;
			case 'defer_style':
				rows.push(['What happens', ['These stylesheets ', mark('was', 'hold up the first paint'), '.'], ['They load ', mark('now', 'without holding up the first paint'), '.']]);
				rows.push(['Stylesheets', list(r.handles), list(r.handles), true]);
				break;
			case 'delay_script':
				rows.push(['What happens', ['These scripts ', mark('was', 'load and run with the page'), '.'], ['They load ', mark('now', 'on the first scroll, tap, key press or focus'), '.']]);
				rows.push(['Scripts', list(r.handles), list(r.handles), true]);
				break;
			case 'lazy_iframes':
				rows.push(['What happens', ['Embedded frames ', mark('was', 'load with the page'), '.'], ['Embedded frames ', mark('now', 'load when a visitor scrolls near them'), '.']]);
				break;
			case 'video_facade':
				rows.push(['What happens', ['Each player ', mark('was', 'downloads before anyone presses play'), '.'], ['A preview with a play button shows. ', mark('now', 'The player loads on click'), '.']]);
				rows.push(['Embeds', detail(r), detail(r)]);
				break;
			case 'video_preload':
				rows.push(['What happens', ['Click-to-play videos ', mark('was', 'start downloading straight away'), '.'], ['They ', mark('now', 'download when someone presses play'), '.']]);
				break;
			case 'video_poster_only':
				rows.push(['What happens', ['Background videos ', mark('was', 'play by themselves'), '.'], ['Phones ', mark('now', 'show the poster image instead'), '.']]);
				break;
			case 'recipe':
				rows.push(['What happens', ['The plugin\'s files ', mark('was', 'load as it ships them'), '.'], [mark('now', r.what || 'Files for unused features are dropped.')]]);
				rows.push(['Recipe', r.recipe, r.recipe, true]);
				break;
			default:
				rows.push(['What happens', 'As now.', r.what || '']);
				if (targets) { rows.push(['Targets', list(targets), list(targets), true]); }
		}
		return rows;
	}

	function compare(r, rightNote, choice) {
		var head = el('div', { class: 'cmp-row cmp-head' }, [
			el('div', { class: 'cmp-cell' }, [icon('globe'), el('div', {}, [el('b', {}, 'Without'), el('small', {}, 'What visitors get now')])]),
			el('div', { class: 'cmp-cell' }, [icon('flask'), el('div', {}, [el('b', {}, 'With this rule'), el('small', {}, rightNote)])])
		]);
		var rows = describe(r).map(function (row) {
			var cls = 'v' + (row[3] ? ' code' : '');
			return el('div', { class: 'cmp-row' }, [
				el('div', { class: 'cmp-cell' }, [el('span', { class: 'k' }, row[0]), el('div', { class: cls, style: row[3] ? 'white-space:pre-line' : null }, row[1])]),
				el('div', { class: 'cmp-cell' }, [el('span', { class: 'k' }, row[0]), el('div', { class: cls, style: row[3] ? 'white-space:pre-line' : null }, row[2])])
			]);
		});
		return el('div', { class: 'ssc-compare' }, [head].concat(rows, choice ? [choice] : []));
	}

	/* ---------- The list: saved rules, plus fixes the page check suggested ---------- */

	function statusOf(r) {
		if (r.enabled && trialIds.indexOf(r.id) >= 0) { return 'testing'; }
		return r.enabled ? 'on' : 'off';
	}

	function entries() {
		var list = (rules || []).map(function (r) {
			return { key: r.id, rule: r, type: r.type, label: r.label, status: statusOf(r), problem: !!r.problem, text: [r.label, r.what, detail(r)].join(' ') };
		});
		ui.speedCheck.fixes().forEach(function (f, i) {
			list.push({ key: 'fix:' + i + ':' + f.rule.type, fix: f, type: f.rule.type, label: f.title, status: 'suggested', problem: false, text: [f.title, f.why, detail(f.rule)].join(' ') });
		});
		return list;
	}

	var FILTERS = {
		all: ['All', function () { return true; }],
		on: ['On', function (e) { return e.status === 'on' || e.status === 'testing'; }],
		off: ['Off', function (e) { return e.status === 'off'; }],
		suggested: ['Suggested', function (e) { return e.status === 'suggested'; }],
		problem: ['Problems', function (e) { return e.problem; }]
	};

	function visible(all) {
		var q = query.trim().toLowerCase();
		return all.filter(FILTERS[filter][1]).filter(function (e) { return !q || e.text.toLowerCase().indexOf(q) >= 0; });
	}

	/* Suggestions first, so a fix waiting to be tried is the first thing seen. Then rules by kind. */
	function ordered(list) {
		var out = list.filter(function (e) { return e.fix; });
		GROUPS.concat(['Other']).forEach(function (g) {
			out = out.concat(list.filter(function (e) { return !e.fix && kind(e.type)[0] === g; }));
		});
		return out;
	}

	var TAG_WORDS = { on: 'On', off: 'Off', testing: 'Testing', suggested: 'Suggested' };

	function tags(e) {
		return el('span', { class: 'tags' }, [
			e.problem ? el('span', { class: 'ssc-tag problem' }, 'Problem') : null,
			el('span', { class: 'ssc-tag ' + e.status }, TAG_WORDS[e.status])
		]);
	}

	function rail(all, shown) {
		var search = el('input', { type: 'text', placeholder: 'Find a rule', 'aria-label': 'Find a rule', value: query, on: { input: function (e) {
			query = e.target.value;
			paint();
			var again = work.querySelector('.ssc-search input');
			if (again) { again.focus(); again.setSelectionRange(query.length, query.length); }
		} } });
		var chips = el('div', { class: 'ssc-chips', role: 'tablist' }, Object.keys(FILTERS).map(function (k) {
			var n = all.filter(FILTERS[k][1]).length;
			if ((k === 'suggested' || k === 'problem') && !n && filter !== k) { return null; }
			return el('button', { type: 'button', role: 'tab', 'aria-selected': String(filter === k), class: filter === k ? 'is-active' : '', on: { click: function () { filter = k; paint(); } } }, [
				FILTERS[k][0], k === 'all' ? null : el('span', { class: 'n ' + k }, n)
			]);
		}));
		var list = el('div', { class: 'ssc-list', on: { keydown: function (e) {
			if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') { return; }
			e.preventDefault();
			var i = shown.map(function (x) { return x.key; }).indexOf(selected) + (e.key === 'ArrowDown' ? 1 : -1);
			if (shown[i]) { select(shown[i].key, true); }
		} } });
		var group = null;
		shown.forEach(function (e) {
			var name = e.fix ? 'Suggested for ' + ui.speedCheck.page().label : kind(e.type)[0];
			if (name !== group) {
				group = name;
				var n = shown.filter(function (x) { return (x.fix ? 'fix' : kind(x.type)[0]) === (e.fix ? 'fix' : kind(e.type)[0]); }).length;
				list.appendChild(el('div', { class: 'ssc-group-head' }, [el('span', {}, name), el('span', {}, n + (e.fix ? ' not applied' : n === 1 ? ' rule' : ' rules'))]));
			}
			list.appendChild(el('button', { type: 'button', class: 'ssc-item' + (e.key === selected ? ' is-selected' : ''), 'data-key': e.key, 'aria-current': e.key === selected ? 'true' : null, on: { click: function () { select(e.key); } } }, [
				icon(e.fix ? 'spark' : kind(e.type)[1]), el('span', { class: 't', title: e.label }, e.label), tags(e)
			]));
		});
		if (!shown.length) { list.appendChild(el('p', { class: 'ssc-none' }, query ? 'Nothing matches "' + query + '".' : 'Nothing here.')); }
		return el('div', { class: 'ssc-rail' }, [
			el('div', { class: 'ssc-search' }, [icon('search', 16), search]),
			chips,
			list,
			el('div', { class: 'ssc-rail-foot' }, [
				el('button', { type: 'button', class: 'button', on: { click: function () { go('check'); } } }, 'Check a page'),
				el('button', { type: 'button', class: 'button', on: { click: function () { go('share'); } } }, 'Import or share')
			])
		]);
	}

	function select(key, focus) {
		selected = key;
		pane = 'overview';
		paint();
		if (focus) {
			var b = work.querySelector('.ssc-item.is-selected');
			if (b) { b.focus(); }
		}
	}

	/* ---------- The chosen item ---------- */

	function pager(shown, i) {
		function step(d) { return function () { if (shown[i + d]) { select(shown[i + d].key); } }; }
		return el('div', { class: 'ssc-pager' }, [
			el('span', {}, (i + 1) + ' of ' + shown.length),
			el('button', { type: 'button', 'aria-label': 'Previous', disabled: i <= 0, on: { click: step(-1) } }, icon('left', 16)),
			el('button', { type: 'button', 'aria-label': 'Next', disabled: i >= shown.length - 1, on: { click: step(1) } }, icon('right', 16))
		]);
	}

	function panes(list) {
		return el('div', { class: 'ssc-seg is-small', role: 'tablist' }, list.map(function (p) {
			return el('button', { type: 'button', role: 'tab', 'aria-selected': String(pane === p[0]), class: pane === p[0] ? 'is-active' : '', on: { click: function () { pane = p[0]; paint(); } } }, p[1]);
		}));
	}

	function facts(r, extra) {
		var raw = {};
		Object.keys(r).forEach(function (k) { if (['what', 'problem', 'where_text', 'where_note'].indexOf(k) < 0) { raw[k] = r[k]; } });
		var pairs = [['Kind', r.type.replace(/_/g, ' ')]].concat(r.what ? [['What it does', r.what]] : [], extra || []);
		if (detail(r)) { pairs.push(['Targets', el('code', {}, detail(r))]); }
		return [
			el('div', { class: 'ssc-facts' }, [].concat.apply([], pairs.map(function (p) { return [el('div', {}, p[0]), el('div', {}, p[1])]; }))),
			el('pre', { class: 'ssc-json' }, JSON.stringify(raw, null, 2))
		];
	}

	function ruleDetail(e, shown, i) {
		var r = e.rule, running = ui.speedTry.isRunning();
		var loggedInOnly = r.where && r.where.visitor === 'logged_in';
		var banner = {
			on: box('good', [el('b', {}, 'On for visitors. '), 'Turning it off undoes it straight away.']),
			testing: box('warn', [el('b', {}, 'Being tested. '), 'It undoes itself within 10 minutes unless you keep it.']),
			off: box('info', [el('b', {}, 'Off. '), 'Visitors are not affected. Test it first to see the difference on real pages.'])
		}[e.status];
		var body;
		if (pane === 'where') {
			body = whereEditor(r, function () { pane = 'overview'; paint(); });
		} else if (pane === 'details') {
			body = el('div', {}, facts(r, [['Where', r.where_text], ['Rule ID', el('code', {}, r.id)]]));
		} else {
			var choice = el('div', { class: 'cmp-row cmp-choice' }, [false, true].map(function (on) {
				var id = 'ssc-' + r.id + '-' + (on ? 'on' : 'off');
				var chosen = !!r.enabled === on;
				return el('div', { class: 'cmp-cell' + (chosen ? ' is-chosen' : ''), on: { click: function (ev) {
					if (ev.target.tagName !== 'INPUT' && ev.target.tagName !== 'LABEL') { document.getElementById(id).click(); }
				} } }, [
					el('input', { type: 'radio', name: 'ssc-switch-' + r.id, id: id, checked: chosen, disabled: running || trial, on: { change: function () { setOn(r, on, choice); } } }),
					el('label', { for: id }, on ? 'On' : 'Off'),
					chosen ? el('span', { class: 'chosen' }, 'Selected') : null
				]);
			}));
			body = el('div', {}, [
				compare(r, 'Where: ' + r.where_text, choice),
				el('p', { class: 'muted', style: 'margin-top:10px' }, '"On" applies the rule straight away with no checks. "Test first" checks real pages before visitors get it.')
			]);
		}
		return el('div', { class: 'ssc-detail' }, [
			el('div', { class: 'ssc-crumb' }, 'Speed rules / ' + kind(r.type)[0]),
			el('div', { class: 'ssc-title-row' }, [el('h2', {}, r.label), pager(shown, i)]),
			banner,
			r.problem ? box('bad', [el('b', {}, 'Problem. '), r.problem]) : null,
			r.where_note ? box('warn', r.where_note) : null,
			panes([['overview', 'Overview'], ['where', 'Where it applies'], ['details', 'Technical details']]),
			body,
			pane === 'where' ? null : el('div', { class: 'ssc-detail-actions' }, [
				!r.enabled && !trial && !loggedInOnly ? el('button', { type: 'button', class: 'button button-primary', disabled: running, on: { click: function () { testRule(r); } } }, 'Test first') : null,
				el('span', { class: 'spacer' }),
				el('button', { type: 'button', class: 'button-link button-link-delete', disabled: running, on: { click: function () { remove(r); } } }, 'Remove rule')
			])
		]);
	}

	function fixDetail(e, shown, i) {
		var f = e.fix, low = f.level === 'low', busy = ui.speedTry.isRunning();
		var page = ui.speedCheck.page();
		var body = pane === 'details'
			? el('div', {}, facts(f.rule, [['Found on', page.label], ['Risk', low ? 'Low' : 'Compare before turning on']]))
			: compare(f.rule, f.rule.where && f.rule.where.device === 'phone' ? 'Where: phones only' : 'Where: every page, until you narrow it');
		return el('div', { class: 'ssc-detail' }, [
			el('div', { class: 'ssc-crumb' }, 'Suggested / ' + page.label),
			el('div', { class: 'ssc-title-row' }, [el('h2', {}, f.title), pager(shown, i)]),
			box('info', [el('b', {}, 'Suggested, not applied yet. '), 'The page check found this. It becomes a rule, and shows as On, only after you test it and turn it on. Nothing changes for visitors until then.']),
			el('p', {}, [f.why, ' ', el('span', { class: 'ssc-tag ' + (low ? 'on' : 'testing') }, low ? 'low risk' : 'compare first')]),
			panes([['overview', 'Overview'], ['details', 'Technical details']]),
			body,
			el('div', { class: 'ssc-detail-actions' }, [
				el('button', { type: 'button', class: 'button button-primary', disabled: busy || trial, on: { click: function () { tryFix(f); } } }, low ? 'Apply' : 'Test and compare'),
				el('span', { class: 'muted' }, low ? 'Tested on real pages first. It undoes itself if a page gets worse.' : 'Shows pages with and without it, then you choose.')
			])
		]);
	}

	function emptyState() {
		return el('div', { class: 'ssc-work', style: 'display:block' }, el('div', { class: 'ssc-empty' }, [
			icon('gauge', 28),
			el('h2', {}, 'No speed rules yet'),
			el('p', {}, 'Check a page to find fixes for it. Each fix is tested on real pages before your visitors get it.'),
			el('div', { class: 'toolbar' }, [
				el('button', { type: 'button', class: 'button button-primary', on: { click: function () { go('check'); } } }, 'Check a page'),
				el('button', { type: 'button', class: 'button', on: { click: function () { go('share'); } } }, 'Import rules')
			])
		]));
	}

	function workbench() {
		if (rules === null) {
			return loadError ? box('bad', [loadError + ' ', el('button', { type: 'button', class: 'button', on: { click: function () { load(); } } }, 'Try again')]) : el('p', { class: 'ssc-loading' }, 'Loading rules…');
		}
		var all = ordered(entries());
		if (!all.length) { return emptyState(); }
		var shown = visible(all);
		var keys = shown.map(function (e) { return e.key; });
		if (keys.indexOf(selected) < 0) { selected = keys[0] || null; pane = 'overview'; }
		var i = keys.indexOf(selected);
		var right = i < 0 ? el('div', { class: 'ssc-detail' }, el('p', { class: 'muted' }, 'Nothing matches this filter.'))
			: shown[i].fix ? fixDetail(shown[i], shown, i) : ruleDetail(shown[i], shown, i);
		return el('div', { class: 'ssc-work' }, [rail(all, shown), right]);
	}

	/* ---------- Actions ---------- */

	function setOn(r, on, choice) {
		if (ui.speedTry.isRunning() || !!r.enabled === on) { return; }
		choice.classList.add('is-busy');
		api('speed/toggle', 'POST', { id: r.id, enabled: on }).then(function (d) {
			keep(d);
			render(box('good', (on ? 'Turned on: ' : 'Turned off: ') + r.label + '. ' + cleared(d.cleared)));
		}).catch(fail);
	}

	function remove(r) {
		if (ui.speedTry.isRunning()) { return; }
		if (window.confirm('Remove this rule? You can add it back by importing it again.')) {
			api('speed/delete', 'POST', { id: r.id }).then(function (d) { keep(d); render(box('good', 'Rule removed. ' + cleared(d.cleared))); }).catch(fail);
		}
	}

	/* Tests on pages the rule may apply to, as the device it is for. */
	function testRule(r) {
		api('speed/test-pages', 'POST', { ids: [r.id], chosen: ui.speedCheck.chosen() }).then(function (t) {
			if (!t.pages.length) { render(box('bad', t.reason)); return; }
			ui.speedTry.test({ ids: [r.id], label: r.label, pages: t.pages, device: t.device });
		}).catch(fail);
	}

	function tryFix(f) {
		ui.speedTry.tryRules([f.rule], { label: f.title, auto: f.level === 'low', pages: ui.speedCheck.pages() }).catch(fail);
	}

	/* A fix tried from anywhere on this tab becomes the chosen rule, so the result is in view when the test ends. */
	ui.onRulesAdded = function (ids) {
		if (ids && ids.length) { selected = ids[0]; filter = 'all'; query = ''; pane = 'overview'; view = 'rules'; }
	};

	/* ---------- Where a rule applies. Nothing ticked and nothing typed means everywhere. ---------- */

	function whereEditor(r, done) {
		var w = r.where || { types: [], include: [], exclude: [], device: 'all', visitor: 'all' };
		var ticks = types.map(function (t) {
			var c = el('input', { type: 'checkbox', checked: w.types.indexOf(t.value) >= 0 });
			c.dataset.value = t.value;
			return el('label', { class: 'where-type' }, [c, ' ' + t.label]);
		});
		var include = el('textarea', { rows: 2, class: 'rules-json', placeholder: '/services/*' });
		include.value = w.include.join('\n');
		var exclude = el('textarea', { rows: 2, class: 'rules-json', placeholder: '/checkout/*' });
		exclude.value = w.exclude.join('\n');
		function pick(values, current) {
			var s = el('select', {}, values.map(function (v) { return el('option', { value: v[0] }, v[1]); }));
			s.value = current;
			return s;
		}
		var device = pick([['all', 'All devices'], ['phone', 'Phones only'], ['desktop', 'Desktop only']], w.device);
		var visitor = pick([['all', 'Everyone'], ['logged_out', 'Logged-out visitors only'], ['logged_in', 'Logged-in users only']], w.visitor);
		var msg = el('div', {});
		var locked = ui.speedTry.isRunning() || trial;
		return el('div', { class: 'where-editor' }, [
			el('p', {}, [el('b', {}, 'Now: '), r.where_text]),
			el('p', {}, el('b', {}, 'Page types')),
			el('p', { class: 'muted' }, 'Tick none to apply on every page type.'),
			el('div', { class: 'where-types' }, ticks),
			el('p', {}, [el('b', {}, 'Only at these addresses'), el('span', { class: 'muted' }, ' One per line. * matches anything, so /services/* covers every page under /services/. Leave empty for all.')]),
			include,
			el('p', {}, [el('b', {}, 'Never at these addresses'), el('span', { class: 'muted' }, ' For example /checkout/* or /contact/.')]),
			exclude,
			el('div', { class: 'toolbar' }, [el('label', {}, ['Device: ', device]), el('label', {}, ['Visitor: ', visitor])]),
			msg,
			locked ? box('warn', 'Finish the running test before changing where a rule applies.') : null,
			el('div', { class: 'toolbar' }, [
				el('button', { type: 'button', class: 'button button-primary', disabled: locked, on: { click: function () {
					var where = {
						types: ticks.map(function (l) { return l.firstChild; }).filter(function (c) { return c.checked; }).map(function (c) { return c.dataset.value; }),
						include: lines(include.value), exclude: lines(exclude.value), device: device.value, visitor: visitor.value
					};
					api('speed/where', 'POST', { id: r.id, where: where }).then(function (d) {
						keep(d);
						pane = 'overview';
						render(box('good', 'Saved where "' + r.label + '" applies. ' + (r.enabled ? cleared(d.cleared) : '')));
					}).catch(function (e) { msg.textContent = ''; msg.appendChild(box('bad', e.message)); });
				} } }, 'Save'),
				el('button', { type: 'button', class: 'button', on: { click: done } }, 'Cancel')
			])
		]);
	}

	/* ---------- Other speed plugins, and a test left running ---------- */

	function othersBox() {
		if (!others.length) { return null; }
		return el('div', { class: 'card', style: 'margin-top:16px' }, [
			el('h2', {}, 'Other speed plugins on this site'),
			el('ul', { class: 'list' }, others.map(function (p) {
				return el('li', {}, p.name + ': ' + (p.does.length ? p.does.join(', ') : p.known ? 'none of the jobs these rules do' : 'its settings could not be read, so check them for overlap yourself') + '.');
			})),
			overlaps.length ? box('warn', [el('b', {}, 'Possible conflicts:'), el('ul', { class: 'list' }, overlaps.map(function (o) { return el('li', {}, o); }))]) : null
		]);
	}

	/* A test left unfinished, say by a closed tab. It undoes itself in minutes if nobody decides. */
	function trialBox() {
		if (!trial || ui.speedTry.isRunning()) { return null; }
		function act(path, msg) { api(path, 'POST').then(function () { load(box('good', msg)); ui.speedCheck.refresh(); }).catch(fail); }
		return box('warn', [
			el('b', {}, 'A speed test did not finish, so its change is on for now. '),
			'It will undo itself within 10 minutes unless you keep it.',
			el('div', { class: 'toolbar' }, [
				el('button', { type: 'button', class: 'button', on: { click: function () { act('speed/undo', 'The change was undone.'); } } }, 'Undo now'),
				el('button', { type: 'button', class: 'button', on: { click: function () { act('speed/keep', 'The change was kept.'); } } }, 'Keep it')
			])
		]);
	}

	/* ---------- Rules as a file for another site. Nothing is saved until the check has been read and accepted. ---------- */

	function profileCard() {
		var text = el('textarea', { class: 'rules-json', rows: 6, spellcheck: 'false', placeholder: 'Choose a profile file, or paste its contents here.' });
		var file = el('input', { type: 'file', accept: '.json,application/json', on: { change: function () {
			var f = file.files[0];
			if (!f) { return; }
			var reader = new FileReader();
			reader.onload = function () { text.value = String(reader.result); };
			reader.readAsText(f);
		} } });
		var out = el('div', {});
		function check() {
			var data;
			try { data = JSON.parse(text.value); } catch (e) { out.textContent = ''; out.appendChild(box('bad', 'That is not valid JSON: ' + e.message)); return; }
			api('speed/profile-check', 'POST', { profile: data }).then(function (d) { review(data, d.rows); }).catch(function (e) {
				out.textContent = '';
				out.appendChild(box('bad', e.message));
			});
		}
		function review(data, rows) {
			var bad = rows.filter(function (r) { return r.status === 'invalid'; }).length;
			var keepOn = el('input', { type: 'checkbox' });
			var words = { 'new': 'New', replace: 'Replaces a rule', invalid: 'Not valid' };
			out.textContent = '';
			out.appendChild(el('div', { class: 'scroll section' }, el('table', { class: 'widefat striped data' }, [
				el('thead', {}, el('tr', {}, [el('th', {}, 'Rule'), el('th', {}, 'Here')])),
				el('tbody', {}, rows.map(function (r) {
					return el('tr', {}, [
						el('td', {}, [r.label || '(no name)', r.what ? el('div', { class: 'sub' }, r.what) : null,
							r.error ? el('div', { class: 'sub problem' }, r.error) : null].concat(r.warnings.map(function (w) { return el('div', { class: 'sub problem' }, w); }))),
						el('td', {}, el('span', { class: 'pill ' + (r.status === 'invalid' ? 'poor' : 'state') }, words[r.status]))
					]);
				}))
			])));
			if (bad) {
				out.appendChild(box('bad', 'Nothing can be imported until the rule(s) marked "Not valid" are fixed. Nothing was changed.'));
				return;
			}
			out.appendChild(el('p', {}, el('label', {}, [keepOn, ' Also turn on rules the file marks as on, without testing them here'])));
			out.appendChild(el('div', { class: 'toolbar' }, el('button', { type: 'button', class: 'button button-primary', on: { click: function () {
				api('speed/profile-import', 'POST', { profile: data, keep_on: keepOn.checked }).then(function (d) {
					setRules(d.rules);
					setView('rules');
					filter = 'all';
					render(box('good', d.imported + ' rule(s) imported' + (keepOn.checked ? '.' : ', all off. Use "Test first" to try each one on this site.')));
				}).catch(function (e) { out.appendChild(box('bad', e.message)); });
			} } }, 'Import ' + rows.length + ' rule(s)')));
		}
		function download() {
			api('speed/profile').then(function (profile) {
				var link = el('a', {
					href: URL.createObjectURL(new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' })),
					download: 'speed-profile-' + location.hostname + '-' + new Date().toISOString().slice(0, 10) + '.json'
				});
				document.body.appendChild(link);
				link.click();
				link.remove();
				setTimeout(function () { URL.revokeObjectURL(link.href); }, 2000);
			}).catch(fail);
		}
		var has = rules && rules.length;
		return el('div', {}, [
			el('div', { class: 'card' }, [
				el('h2', {}, 'Share these rules'),
				el('p', { class: 'muted' }, has ? 'Download this site\'s ' + rules.length + ' rule(s) as a profile file, then import it on another site.' : 'This site has no rules to share yet.'),
				has ? el('div', { class: 'toolbar' }, el('button', { type: 'button', class: 'button', on: { click: download } }, 'Download profile')) : null
			]),
			el('div', { class: 'card' }, [
				el('h2', {}, 'Import a profile'),
				el('p', { class: 'muted' }, 'You see what a profile would do here before anything changes, and imported rules start off.'),
				el('p', {}, file),
				text,
				el('div', { class: 'toolbar' }, el('button', { type: 'button', class: 'button', on: { click: check } }, 'Check profile')),
				out
			])
		]);
	}

	/* ---------- Rule history: every change is a numbered version that can be put back ---------- */

	function when(ts) {
		return new Date(ts * 1000).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
	}

	function ago(ts) {
		var s = Math.max(0, Date.now() / 1000 - ts);
		if (s < 60) { return 'just now'; }
		if (s < 3600) { return Math.round(s / 60) + ' min ago'; }
		if (s < 86400) { return Math.round(s / 3600) + ' h ago'; }
		var days = Math.round(s / 86400);
		return days + (days === 1 ? ' day ago' : ' days ago');
	}

	function restoreVersion(v) {
		if (ui.speedTry.isRunning() || trial) { return; }
		var on = v.rules.filter(function (r) { return r.enabled; }).length;
		if (!window.confirm('Restore version ' + v.id + '? Every speed rule goes back to how it was then: ' + v.rules.length + ' rule(s), ' + on + ' on. The restore is recorded too, so you can go back again.')) { return; }
		api('speed/history-restore', 'POST', { version: v.id }).then(function (d) {
			keep(d);
			setView('rules');
			filter = 'all';
			selected = null;
			render(box('good', 'Restored version ' + v.id + '. ' + cleared(d.cleared)));
		}).catch(fail);
	}

	function versionRow(v) {
		var on = v.rules.filter(function (r) { return r.enabled; }).length;
		var locked = ui.speedTry.isRunning() || trial;
		return el('div', { class: 'ssc-version-row' + (v.current ? ' is-current' : '') }, [
			el('div', { class: 'ssc-version-no' }, '#' + v.id),
			el('div', { class: 'ssc-version-main' }, [
				el('div', { class: 'ssc-version-note' }, [el('span', {}, v.note), v.current ? el('span', { class: 'ssc-tag on' }, 'Current') : null]),
				el('div', { class: 'ssc-version-meta muted' }, [v.by ? v.by + ' · ' : '', el('span', { title: when(v.at) }, ago(v.at)), ' · ' + when(v.at)]),
				el('details', { class: 'ssc-version-rules' }, [
					el('summary', {}, v.rules.length + ' rule' + (v.rules.length === 1 ? '' : 's') + ', ' + on + ' on'),
					v.rules.length ? el('ul', {}, v.rules.map(function (r) {
						return el('li', {}, [el('span', { class: 'ssc-tag ' + (r.enabled ? 'on' : 'off') }, r.enabled ? 'On' : 'Off'), ' ', r.label]);
					})) : el('p', { class: 'muted' }, 'No rules.')
				])
			]),
			v.current ? el('span', {}) : el('button', { type: 'button', class: 'button', disabled: locked, title: locked ? 'Finish the running test first' : null, on: { click: function () { restoreVersion(v); } } }, 'Restore')
		]);
	}

	function historyView() {
		var host = el('div', { class: 'card' }, el('p', { class: 'ssc-loading' }, 'Loading history…'));
		api('speed/history').then(function (d) {
			host.textContent = '';
			host.appendChild(el('h2', {}, 'Rule history'));
			host.appendChild(el('p', { class: 'muted' }, 'Every change to the speed rules, newest first, with who made it. Restoring a version sets every rule back exactly as it was then, on or off, and the restore is recorded here too. The last ' + d.keep + ' versions are kept.'));
			host.appendChild(d.versions.length ? el('div', { class: 'ssc-versions' }, d.versions.map(versionRow))
				: box('info', 'No changes yet. From now on, every change to the speed rules is kept here.'));
		}).catch(function (e) {
			host.textContent = '';
			host.appendChild(box('bad', e.message));
		});
		return host;
	}

	/* ---------- Drawing ---------- */

	function setView(v) {
		view = v;
		if (history.replaceState) { history.replaceState(null, '', v === 'rules' ? location.pathname + location.search : '#' + v); }
	}

	function go(v) {
		setView(v);
		paintViews();
		paint();
	}

	function paintViews() {
		var n = rules ? rules.length : 0, s = ui.speedCheck.fixes().length;
		var list = [
			['rules', 'list', 'Rules', n || s ? el('span', { class: 'n' }, n && s ? n + ' · ' + s + ' suggested' : s ? s + ' suggested' : n) : null],
			['check', 'gauge', 'Check a page', null],
			['share', 'share', 'Import or share', null],
			['history', 'clock', 'History', null]
		];
		viewsHost.textContent = '';
		viewsHost.appendChild(el('div', { class: 'ssc-views' }, el('div', { class: 'ssc-seg', role: 'tablist' }, list.map(function (v) {
			return el('button', { type: 'button', role: 'tab', 'aria-selected': String(view === v[0]), class: view === v[0] ? 'is-active' : '', on: { click: function () { go(v[0]); } } }, [icon(v[1], 16), v[2], v[3]]);
		}))));
	}

	/* Only the part below the view switch. The test frames above it must never move, or they reload. */
	function paint() {
		work.textContent = '';
		if (view === 'check') { work.appendChild(ui.speedCheck.host); return; }
		if (view === 'share') { work.appendChild(profileCard()); return; }
		if (view === 'history') { work.appendChild(historyView()); return; }
		work.appendChild(workbench());
		var o = othersBox();
		if (o) { work.appendChild(o); }
	}

	function render(note) {
		// Redrawing would move the test's frames, and a moved frame reloads and ruins the measurement.
		if (ui.speedTry.isRunning()) { return; }
		paintViews();
		show(note || null, trialBox(), ui.speedTry.host, viewsHost, work);
		paint();
	}

	function load(note) {
		return api('speed').then(function (d) { keep(d); render(note); }).catch(function (e) {
			if (rules === null) { loadError = e.message; }
			fail(e);
		});
	}
	ui.speedReload = function () { return load(); };

	/* The page check found new fixes, or lost some. Redraw the list only when that changes what it shows. */
	ui.onFixes = function () {
		var sig = JSON.stringify(ui.speedCheck.fixes().map(function (f) { return f.title; })) + ui.speedCheck.page().url;
		if (sig === fixSig) { return; }
		fixSig = sig;
		paintViews();
		if (view === 'rules' && !ui.speedTry.isRunning()) { paint(); }
	};

	ui.speedCheck.start();
	render();
	load();
}());
