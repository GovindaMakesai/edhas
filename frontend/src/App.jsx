import { useEffect, useMemo, useState } from 'react';
import { I, Icon } from './icons';
import './App.css';

const DEPARTMENTS = ['Production', 'Quality', 'Maintenance'];
const VIEWS = [
  { id: 'dashboard', label: 'Dashboard', crumb: 'Overview', icon: I.dashboard },
  { id: 'inventory', label: 'Inventory', crumb: 'Inventory', icon: I.boxes },
  { id: 'issue', label: 'Issue Material', crumb: 'Issue material', icon: I.issue },
  { id: 'history', label: 'Issue History', crumb: 'Issue history', icon: I.history },
];

const emptyForm = {
  item_id: '',
  quantity: '',
  department: '',
  employee_name: '',
  remarks: '',
};

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function todayLabel() {
  return new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'MF';
  return parts.slice(0, 2).map((part) => part[0]).join('').toUpperCase();
}

function stockStatus(item) {
  if (item.quantity <= 0) return 'out';
  if (item.quantity <= item.minimum_quantity) return 'low';
  return 'ok';
}

const STATUS_LABEL = { ok: 'In stock', low: 'Low stock', out: 'Out of stock' };

async function readJson(response) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

function errorText(payload) {
  if (payload?.errors) {
    return Object.values(payload.errors).flat().join(' ');
  }
  return payload?.message || 'Request failed.';
}

function matches(query, ...values) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return values.some((value) => String(value || '').toLowerCase().includes(needle));
}

export default function App() {
  const [items, setItems] = useState([]);
  const [issues, setIssues] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [view, setView] = useState('dashboard');
  const [query, setQuery] = useState('');
  const [navOpen, setNavOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);

  const selected = useMemo(
    () => items.find((item) => String(item.id) === String(form.item_id)) || null,
    [items, form.item_id]
  );

  const stats = useMemo(() => {
    const units = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
    const low = items.filter((item) => stockStatus(item) === 'low').length;
    return {
      items: items.length,
      units,
      low,
      issues: issues.length,
    };
  }, [items, issues]);

  const lowItems = useMemo(
    () => items.filter((item) => stockStatus(item) !== 'ok'),
    [items]
  );

  const visibleItems = useMemo(
    () => items.filter((item) => matches(query, item.code, item.name)),
    [items, query]
  );

  const visibleIssues = useMemo(
    () => issues.filter((issue) => matches(
      query,
      issue.reference,
      issue.item_name,
      issue.item_code,
      issue.department,
      issue.employee_name
    )),
    [issues, query]
  );

  const current = VIEWS.find((item) => item.id === view) || VIEWS[0];

  async function loadData() {
    const [itemsRes, issuesRes] = await Promise.all([
      fetch('/api/items'),
      fetch('/api/issues'),
    ]);
    const itemsPayload = await readJson(itemsRes);
    const issuesPayload = await readJson(issuesRes);

    if (!itemsRes.ok || !issuesRes.ok) {
      throw new Error(errorText(itemsRes.ok ? issuesPayload : itemsPayload));
    }

    setItems(Array.isArray(itemsPayload) ? itemsPayload : []);
    setIssues(Array.isArray(issuesPayload) ? issuesPayload : []);
  }

  useEffect(() => {
    loadData()
      .catch((err) => setLoadError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 5200);
    return () => clearTimeout(timer);
  }, [toast]);

  function openView(next) {
    setView(next);
    setNavOpen(false);
    setAlertsOpen(false);
  }

  function updateField(event) {
    const { name, value } = event.target;
    setForm((currentForm) => ({ ...currentForm, [name]: value }));
    setFieldErrors((currentErrors) => ({ ...currentErrors, [name]: '' }));
  }

  function validate() {
    const errors = {};
    if (!form.item_id) errors.item_id = 'Select a material to issue.';
    const quantity = Number(form.quantity);
    if (form.quantity === '' || !Number.isInteger(quantity) || quantity < 1) {
      errors.quantity = 'Enter a positive whole number.';
    } else if (selected && quantity > selected.quantity) {
      errors.quantity = `Cannot exceed available stock (${selected.quantity}).`;
    }
    if (!form.department) errors.department = 'Choose a department.';
    if (!form.employee_name.trim()) errors.employee_name = 'Employee name is required.';
    return errors;
  }

  async function submitIssue(event) {
    event.preventDefault();
    setError('');
    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    setSubmitting(true);
    try {
      const response = await fetch('/api/issues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          item_id: Number(form.item_id),
          quantity: Number(form.quantity),
          department: form.department,
          employee_name: form.employee_name.trim(),
          remarks: form.remarks.trim() || null,
        }),
      });
      const payload = await readJson(response);
      if (!response.ok) {
        throw new Error(errorText(payload));
      }

      const reference = payload.issue?.reference ? ` ${payload.issue.reference}` : '';
      setToast({
        type: 'success',
        message: `${payload.message || 'Material issued successfully.'} Reference${reference}.`,
      });
      setForm((currentForm) => ({ ...currentForm, quantity: '', remarks: '' }));
      await loadData();
    } catch (err) {
      setError(err.message);
      setToast({ type: 'error', message: err.message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="shell">
      <div
        className={navOpen ? 'scrim show' : 'scrim'}
        onClick={() => setNavOpen(false)}
      />
      <aside className={navOpen ? 'sidebar open' : 'sidebar'}>
        <div className="brand">
          <span className="mark" aria-hidden="true">
            <span />
            <span />
          </span>
          <div>
            <strong>MaterialFlow</strong>
            <small>Edhaas stores</small>
          </div>
        </div>

        <nav className="nav">
          {VIEWS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={view === item.id ? 'nav-link active' : 'nav-link'}
              onClick={() => openView(item.id)}
            >
              <Icon>{item.icon}</Icon>
              {item.label}
            </button>
          ))}
        </nav>

        <div className="profile">
          <span className="avatar">SK</span>
          <div>
            <strong>Storekeeper</strong>
            <small>Stores desk</small>
          </div>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <button
            type="button"
            className="icon-btn menu-btn"
            aria-label="Open navigation"
            onClick={() => setNavOpen(true)}
          >
            <Icon>{I.menu}</Icon>
          </button>
          <div className="titles">
            <p className="crumb">MaterialFlow <Icon size={14}>{I.chevron}</Icon> {current.crumb}</p>
            <h1>{current.label}</h1>
          </div>
          <label className="search">
            <Icon size={16}>{I.search}</Icon>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search code, item, or issue"
              aria-label="Search"
            />
          </label>
          <div className="top-meta">
            <time>{todayLabel()}</time>
            <div className="alert-wrap">
              <button
                type="button"
                className="icon-btn"
                aria-label="Low stock alerts"
                onClick={() => setAlertsOpen((open) => !open)}
              >
                <Icon>{I.bell}</Icon>
                {stats.low > 0 && <span className="dot">{stats.low}</span>}
              </button>
              {alertsOpen && (
                <div className="alert-pop">
                  <strong>Stock alerts</strong>
                  {lowItems.length === 0 && <p>All materials are above minimum.</p>}
                  {lowItems.map((item) => (
                    <button key={item.id} type="button" onClick={() => openView('inventory')}>
                      <span>{item.name}</span>
                      <em className={`badge ${stockStatus(item)}`}>{item.quantity} left</em>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <span className="avatar">SK</span>
          </div>
        </header>

        <main className="content">
          {loadError && <p className="banner error">{loadError}</p>}

          {view === 'dashboard' && (
            <section className="fade">
              <div className="welcome">
                <div>
                  <h2>{greeting()}, Storekeeper</h2>
                  <p>Here&apos;s what&apos;s happening with your inventory today.</p>
                </div>
                <button type="button" className="primary" onClick={() => openView('issue')}>
                  Issue material
                </button>
              </div>

              <div className="kpis">
                <Kpi icon={I.layers} tone="violet" label="Total inventory items" value={stats.items} loading={loading} />
                <Kpi icon={I.package} tone="green" label="Total available units" value={stats.units} loading={loading} />
                <Kpi icon={I.alert} tone="amber" label="Low stock items" value={stats.low} loading={loading} />
                <Kpi icon={I.receipt} tone="blue" label="Total material issues" value={stats.issues} loading={loading} />
              </div>

              <div className="split">
                <article className="card">
                  <header className="card-head">
                    <div>
                      <h3>Needs attention</h3>
                      <p>Materials sitting at or below their minimum level.</p>
                    </div>
                    <button type="button" className="text-btn" onClick={() => openView('inventory')}>View inventory</button>
                  </header>
                  {loading ? <SkeletonRows /> : (
                    <AttentionList
                      items={lowItems.filter((item) => matches(query, item.code, item.name))}
                      filtered={Boolean(query) && lowItems.length > 0}
                    />
                  )}
                </article>
                <article className="card">
                  <header className="card-head">
                    <div>
                      <h3>Recent issues</h3>
                      <p>Newest movements from the stores ledger.</p>
                    </div>
                    <button type="button" className="text-btn" onClick={() => openView('history')}>View history</button>
                  </header>
                  {loading ? <SkeletonRows /> : (
                    <RecentList
                      issues={visibleIssues.slice(0, 5)}
                      filtered={Boolean(query) && issues.length > 0}
                      onEmpty={() => openView('issue')}
                    />
                  )}
                </article>
              </div>
            </section>
          )}

          {view === 'inventory' && (
            <section className="fade card">
              <header className="card-head">
                <div>
                  <h3>Available stock</h3>
                  <p>Live quantities from the store. Low and empty lines stay easy to spot.</p>
                </div>
              </header>
              {loading ? <SkeletonTable cols={5} /> : (
                <InventoryTable items={visibleItems} query={query} />
              )}
            </section>
          )}

          {view === 'issue' && (
            <section className="fade issue-layout">
              <form className="card form" onSubmit={submitIssue} noValidate>
                <header className="card-head">
                  <div>
                    <h3>Issue material</h3>
                    <p>Deduct stock and record who received it. Remarks stay optional.</p>
                  </div>
                </header>

                <div className="fields">
                  <Field label="Select material" icon={I.package} error={fieldErrors.item_id}>
                    <select name="item_id" value={form.item_id} onChange={updateField}>
                      <option value="">Choose a material</option>
                      {items.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.code} — {item.name}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field label="Issue quantity" icon={I.hash} error={fieldErrors.quantity}>
                    <input
                      name="quantity"
                      type="number"
                      min="1"
                      step="1"
                      inputMode="numeric"
                      placeholder="0"
                      value={form.quantity}
                      onChange={updateField}
                    />
                  </Field>

                  <Field label="Department" icon={I.building} error={fieldErrors.department}>
                    <select name="department" value={form.department} onChange={updateField}>
                      <option value="">Choose a department</option>
                      {DEPARTMENTS.map((department) => (
                        <option key={department} value={department}>{department}</option>
                      ))}
                    </select>
                  </Field>

                  <Field label="Employee name" icon={I.user} error={fieldErrors.employee_name}>
                    <input
                      name="employee_name"
                      value={form.employee_name}
                      onChange={updateField}
                      maxLength={255}
                      placeholder="Who is receiving this?"
                    />
                  </Field>

                  <Field label="Remarks" icon={I.note} wide>
                    <textarea
                      name="remarks"
                      value={form.remarks}
                      onChange={updateField}
                      maxLength={1000}
                      rows={4}
                      placeholder="Optional note for the ledger"
                    />
                  </Field>
                </div>

                {error && <p className="banner error">{error}</p>}

                <div className="form-actions">
                  <button type="submit" className="primary" disabled={submitting || loading}>
                    {submitting ? 'Confirming…' : 'Confirm Material Issue'}
                  </button>
                </div>
              </form>

              <aside className="card stock-panel">
                <p className="eyebrow">Available stock</p>
                {selected ? (
                  <>
                    <div className="stock-id">
                      <span className="item-mark">{initials(selected.name)}</span>
                      <div>
                        <strong>{selected.name}</strong>
                        <code>{selected.code}</code>
                      </div>
                    </div>
                    <p className={`stock-qty ${stockStatus(selected)}`}>{selected.quantity}</p>
                    <p className="stock-caption">units currently available</p>
                    <dl>
                      <div>
                        <dt>Minimum</dt>
                        <dd>{selected.minimum_quantity}</dd>
                      </div>
                      <div>
                        <dt>Status</dt>
                        <dd><span className={`badge ${stockStatus(selected)}`}>{STATUS_LABEL[stockStatus(selected)]}</span></dd>
                      </div>
                    </dl>
                  </>
                ) : (
                  <div className="empty compact">
                    <Icon size={28}>{I.package}</Icon>
                    <strong>No material selected</strong>
                    <p>Choose an item to see the live quantity before you issue it.</p>
                  </div>
                )}
              </aside>
            </section>
          )}

          {view === 'history' && (
            <section className="fade card">
              <header className="card-head">
                <div>
                  <h3>Issue history</h3>
                  <p>Newest transactions first, exactly as the ledger returns them.</p>
                </div>
              </header>
              {loading ? <SkeletonTable cols={6} /> : (
                <HistoryTable issues={visibleIssues} query={query} />
              )}
            </section>
          )}
        </main>
      </div>

      {toast && (
        <div className={`toast ${toast.type}`} role="status">
          <Icon>{toast.type === 'success' ? I.check : I.alert}</Icon>
          <p>{toast.message}</p>
          <button type="button" aria-label="Dismiss" onClick={() => setToast(null)}>
            <Icon size={16}>{I.close}</Icon>
          </button>
        </div>
      )}
    </div>
  );
}

function Kpi({ icon, tone, label, value, loading }) {
  return (
    <article className={`kpi ${tone}`}>
      <span className="kpi-icon"><Icon>{icon}</Icon></span>
      {loading ? <span className="skeleton num" /> : <strong>{value}</strong>}
      <span>{label}</span>
    </article>
  );
}

function Field({ label, icon, error, wide, children }) {
  return (
    <label className={wide ? 'field wide' : 'field'}>
      <span>{label}</span>
      <div className={error ? 'control invalid' : 'control'}>
        <Icon size={16}>{icon}</Icon>
        {children}
      </div>
      {error && <small>{error}</small>}
    </label>
  );
}

function InventoryTable({ items, query }) {
  if (!items.length) {
    return (
      <div className="empty">
        <Icon size={28}>{I.inbox}</Icon>
        <strong>{query ? 'No matching materials' : 'No materials yet'}</strong>
        <p>{query ? 'Try another code or name.' : 'Seeded inventory will appear here once the API responds.'}</p>
      </div>
    );
  }

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Material</th>
            <th>Code</th>
            <th>Available</th>
            <th>Minimum</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const status = stockStatus(item);
            return (
              <tr key={item.id} className={status}>
                <td data-label="Material">
                  <div className="who">
                    <span className="item-mark">{initials(item.name)}</span>
                    <strong>{item.name}</strong>
                  </div>
                </td>
                <td data-label="Code"><code>{item.code}</code></td>
                <td data-label="Available"><b className="qty">{item.quantity}</b></td>
                <td data-label="Minimum">{item.minimum_quantity}</td>
                <td data-label="Status"><span className={`badge ${status}`}>{STATUS_LABEL[status]}</span></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function HistoryTable({ issues, query }) {
  if (!issues.length) {
    return (
      <div className="empty">
        <Icon size={28}>{I.receipt}</Icon>
        <strong>{query ? 'No matching issues' : 'No issues yet'}</strong>
        <p>{query ? 'Search by reference, item, department, or employee.' : 'Confirmed issues will show up here, newest first.'}</p>
      </div>
    );
  }

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Reference</th>
            <th>Date / time</th>
            <th>Item</th>
            <th>Qty</th>
            <th>Department</th>
            <th>Employee</th>
          </tr>
        </thead>
        <tbody>
          {issues.map((issue) => (
            <tr key={issue.id}>
              <td data-label="Reference"><code>{issue.reference}</code></td>
              <td data-label="Date / time">{formatDate(issue.created_at)}</td>
              <td data-label="Item">{issue.item_name}</td>
              <td data-label="Qty"><b className="qty">{issue.quantity}</b></td>
              <td data-label="Department"><span className={`dept ${issue.department}`}>{issue.department}</span></td>
              <td data-label="Employee">{issue.employee_name}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AttentionList({ items, filtered }) {
  if (!items.length) {
    return (
      <div className="empty compact">
        <Icon size={26}>{filtered ? I.search : I.check}</Icon>
        <strong>{filtered ? 'No matching alerts' : 'Stock looks healthy'}</strong>
        <p>{filtered ? 'Try another code or name.' : 'Nothing is at or below its minimum right now.'}</p>
      </div>
    );
  }

  return (
    <ul className="mini-list">
      {items.map((item) => (
        <li key={item.id}>
          <span className="item-mark">{initials(item.name)}</span>
          <div>
            <strong>{item.name}</strong>
            <code>{item.code}</code>
          </div>
          <span className={`badge ${stockStatus(item)}`}>{item.quantity} / {item.minimum_quantity}</span>
        </li>
      ))}
    </ul>
  );
}

function RecentList({ issues, filtered, onEmpty }) {
  if (!issues.length) {
    return (
      <div className="empty compact">
        <Icon size={26}>{filtered ? I.search : I.receipt}</Icon>
        <strong>{filtered ? 'No matching issues' : 'Ledger is clear'}</strong>
        <p>{filtered ? 'Try a reference, item, or employee.' : 'Issue a material and the reference will land here.'}</p>
        {!filtered && <button type="button" className="text-btn" onClick={onEmpty}>Issue material</button>}
      </div>
    );
  }

  return (
    <ul className="mini-list">
      {issues.map((issue) => (
        <li key={issue.id}>
          <span className="item-mark">{initials(issue.item_name)}</span>
          <div>
            <strong>{issue.item_name}</strong>
            <code>{issue.reference}</code>
          </div>
          <span className={`dept ${issue.department}`}>{issue.quantity}</span>
        </li>
      ))}
    </ul>
  );
}

function SkeletonRows() {
  return (
    <div className="skeleton-stack">
      <span className="skeleton row" />
      <span className="skeleton row" />
      <span className="skeleton row" />
    </div>
  );
}

function SkeletonTable() {
  return (
    <div className="skeleton-stack">
      <span className="skeleton row" />
      <span className="skeleton row" />
      <span className="skeleton row" />
      <span className="skeleton row" />
    </div>
  );
}
