import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { activateOrgUnit, getOrgHierarchy } from "../../api/orgUnit.js";
import { getDataPrincipalCount } from "../../api/dataPrincipal.js";
import DeactivateDialog from "../../components/admin/orgunit/DeactivateDialog.jsx";
import DeleteOrgUnitDialog from "../../components/admin/orgunit/DeleteOrgUnitDialog.jsx";
import EditOrgUnitForm from "../../components/admin/orgunit/EditOrgUnitForm.jsx";
import OrgUnitForm from "../../components/admin/orgunit/OrgUnitForm.jsx";
import OrgUnitRow from "../../components/admin/orgunit/OrgUnitRow.jsx";
import Alert from "../../components/shared/Alert.jsx";
import Modal from "../../components/shared/Modal.jsx";
import { ghostBtn, panel, primaryBtn } from "../../components/shared/ui.js";
import { flatten, summarize, visibleRows } from "../../utils/orgUnit.js";
import { getToken, sessionFromToken } from "../../auth/tokenStorage.js";
import { canNow, isOrgWideNow } from "../../auth/access.js";
import StatTile from "../../components/shared/StatTile.jsx";
import BranchHint from "../../components/shared/BranchHint.jsx";

export default function OrgUnits() {
    const { query = "" } = useOutletContext() || {};
    const [tree, setTree] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [collapsed, setCollapsed] = useState(() => new Set());
    const [dialog, setDialog] = useState(null);
    const [busyId, setBusyId] = useState(null);
    // Every customer in the organisation (from the count API). Used to show customers that sit in no unit.
    const [orgCustomers, setOrgCustomers] = useState(null);
    const myOrgId = useMemo(() => sessionFromToken(getToken() || "")?.organizationId || "", []);

    const flat = useMemo(() => flatten(tree), [tree]);
    const stats = useMemo(() => summarize(flat), [flat]);
    const rows = useMemo(() => visibleRows(tree, collapsed, query), [tree, collapsed, query]);
    // The backend counts customers per unit, but a customer added by someone with no unit belongs to no unit at all.
    // Those only show up in the organisation-wide total, so the difference is shown here instead of a silent 0.
    const unassigned = isOrgWideNow() && orgCustomers !== null ? Math.max(0, orgCustomers - stats.customers) : 0;
    const parents = useMemo(() => flat.filter((u) => u.children.length > 0).map((u) => u.id), [flat]);

    const load = useCallback(async () => {
        const [res, count] = await Promise.all([getOrgHierarchy(), getDataPrincipalCount()]);
        setOrgCustomers(count.ok ? count.data : null);
        if (res.ok) {
            setTree(res.data);
            setError("");
        } else {
            setError(res.error);
        }
        setLoading(false);
    }, []);

    useEffect(() => {
        let active = true;
        Promise.all([getOrgHierarchy(), getDataPrincipalCount()]).then(([res, count]) => {
            if (!active) return;
            setOrgCustomers(count.ok ? count.data : null);
            if (res.ok) setTree(res.data);
            else setError(res.error);
            setLoading(false);
        });
        return () => { active = false; };
    }, []);

    useEffect(() => {
        if (!notice) return undefined;
        const timer = setTimeout(() => setNotice(""), 4500);
        return () => clearTimeout(timer);
    }, [notice]);

    const closeDialog = () => setDialog(null);

    const afterCreate = async (message, parentId) => {
        if (parentId) {
            setCollapsed((prev) => {
                const next = new Set(prev);
                next.delete(parentId);
                return next;
            });
        }
        setNotice(message);
        closeDialog();
        await load();
    };

    const afterDeactivate = async (message) => {
        setNotice(message);
        closeDialog();
        await load();
    };

    const activate = async (unit) => {
        setBusyId(unit.id);
        setError("");
        const res = await activateOrgUnit(unit.id);
        setBusyId(null);
        if (!res.ok) return setError(res.error);
        setNotice(`${unit.name} was activated.`);
        await load();
    };

    const toggleCollapse = (id) =>
        setCollapsed((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });

    return (
        <>
            <div className="space-y-6" style={{ animation: "pg-rise .6s ease-out both" }}>
                <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <h1 className="text-[26px] font-bold tracking-tight text-ink sm:text-[28px]">Organisation hierarchy</h1>
                        <p className="mt-1 text-sm text-ink-3">Zones, circles and divisions that staff and customers belong to.</p>
                    </div>
                    {canNow(["OrgUnit.Manage"]) && <button type="button" onClick={() => setDialog({ type: "form", parent: null })} className={primaryBtn}>New top-level unit</button>}
                </div>

                <Alert>{error}</Alert>
                <Alert tone="success">{notice}</Alert>

                {!loading && flat.length > 0 && (
                    <section aria-label="Summary" className={`grid gap-4 sm:grid-cols-2 ${unassigned > 0 ? "xl:grid-cols-5" : "xl:grid-cols-4"}`}>
                        <StatTile label="Units" value={stats.units} icon="building" tone="info" hint="In the hierarchy" />
                        <StatTile label="Active units" value={stats.active} total={stats.units} icon="check" tone="ok" colorValue hint="Open for assignment" />
                        <StatTile label="Staff assigned" value={stats.staff} icon="users" tone="violet" hint="Active staff in units" />
                        <StatTile label="Customers in units" value={stats.customers} icon="rights" tone="warn" hint="Data principals placed in a unit" />
                        {unassigned > 0 && <StatTile label="Not in any unit" value={unassigned} icon="alert" tone="bad" colorValue hint="Customers saved without a unit" />}
                    </section>
                )}

                {unassigned > 0 && (
                    <Alert tone="warning">
                        <b>{unassigned.toLocaleString()}</b> {unassigned === 1 ? "customer is" : "customers are"} not placed in any unit, so {unassigned === 1 ? "it does" : "they do"} not appear in the unit counts below. A new customer goes into the unit of the person who adds them. Assign that person to a unit (Staff → Change unit, or Users → Edit), have them sign in again, then add customers.
                    </Alert>
                )}

                <div className={`${panel} overflow-hidden`}>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-4 sm:px-5">
                        <p className="text-sm text-ink-3">Expand a unit to see its sub-units. Counts include all sub-units.</p>
                        <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => setCollapsed(new Set())} disabled={!collapsed.size} className={ghostBtn}>Expand all</button>
                            <button type="button" onClick={() => setCollapsed(new Set(parents))} disabled={!parents.length} className={ghostBtn}>Collapse all</button>
                            <button type="button" onClick={load} className={ghostBtn}>Refresh</button>
                        </div>
                    </div>

                    {loading ? (
                        <div role="status" aria-label="Loading hierarchy" className="space-y-3 px-5 py-6">
                            {[0, 1, 2].map((i) => (
                                <div key={i} className="flex items-center gap-3" style={{ paddingLeft: i * 28 }}>
                                    <span className="pg-shimmer h-6 w-20 rounded-full" />
                                    <span className="pg-shimmer h-4 w-40 rounded-md" />
                                    <span className="pg-shimmer h-3 w-24 rounded-md" />
                                </div>
                            ))}
                        </div>
                    ) : rows.length === 0 ? (
                        <div className="px-5 py-6 text-sm text-ink-3">
                            <p>{query ? "No unit matches your search." : error ? "The hierarchy could not be loaded." : "No units yet. Use \"New top-level unit\" to add the first zone."}</p>
                            {!query && !error && <BranchHint />}
                            {!query && !error && myOrgId && (
                                <p className="mt-2 text-xs text-muted">
                                    Showing units for your organisation <span className="font-mono text-ink">{myOrgId}</span>. Units saved under a different OrganizationId will not appear here.
                                </p>
                            )}
                        </div>
                    ) : (
                        <ul role="tree" aria-label="Organisation hierarchy">
                            {rows.map(({ unit, depth }) => (
                                <OrgUnitRow
                                    key={unit.id}
                                    unit={unit}
                                    depth={depth}
                                    collapsed={collapsed.has(unit.id)}
                                    forceOpen={!!query}
                                    onToggle={() => toggleCollapse(unit.id)}
                                    onAdd={() => setDialog({ type: "form", parent: flat.find((u) => u.id === unit.id) })}
                                    onDeactivate={() => setDialog({ type: "deactivate", unit })}
                                    onEdit={() => setDialog({ type: "edit", unit })}
                                    onActivate={() => activate(unit)}
                                    onDelete={() => setDialog({ type: "delete", unit })}
                                    busy={busyId === unit.id}
                                />
                            ))}
                        </ul>
                    )}
                </div>
            </div>

            {dialog?.type === "form" && (
                <Modal title="New unit" onClose={closeDialog}>
                    <OrgUnitForm flat={flat} parent={dialog.parent} onSaved={afterCreate} onClose={closeDialog} />
                </Modal>
            )}
            {dialog?.type === "edit" && (
                <Modal title="Edit unit" onClose={closeDialog}>
                    <EditOrgUnitForm unit={dialog.unit} flat={flat} onSaved={afterDeactivate} onClose={closeDialog} />
                </Modal>
            )}
            {dialog?.type === "delete" && (
                <Modal title="Delete unit" onClose={closeDialog}>
                    <DeleteOrgUnitDialog unit={dialog.unit} onDone={afterDeactivate} onClose={closeDialog} />
                </Modal>
            )}
            {dialog?.type === "deactivate" && (
                <Modal title="Deactivate unit" onClose={closeDialog}>
                    <DeactivateDialog unit={dialog.unit} onDone={afterDeactivate} onClose={closeDialog} />
                </Modal>
            )}
        </>
    );
}
