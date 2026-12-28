import { Navigate, Route } from "react-router-dom";
import ProtectedRoute from "../auth/ProtectedRoute.jsx";
import RouteGuard from "../auth/RouteGuard.jsx";
import { AddUsers, AdminLayout, AdminProfile, AdminTasks, BulkImport, DataIngestion, Campaigns, ConnectorInventory, Dashboard, DataConnectors, MappingApprovals, DataSourceNew, DataPrincipals, DpiaDetail, DpiaForm, DpiaList, GrievanceDetail, GrievanceList, AuditTrail, BreachManagement, ConsentManagement, DataInventory, NoticeBuilder, PrivacyRequests, ComplianceChecklist, RulesActs, NoticeEditor, Notices, OrgUnits, PrivacyRequestDetail, Purposes, Reports, Retention, RoleEditor, RolesPermissions, Staff, WithdrawalTracking } from "./lazyPages.js";

export default function adminRoutes() {
    return (
        <Route
            path="/dashboard"
            element={
                <ProtectedRoute role="admin">
                    <AdminLayout />
                </ProtectedRoute>
            }
        >
            <Route element={<RouteGuard />}>
            <Route index element={<Dashboard />} />
            <Route path="add-users" element={<AddUsers />} />
            <Route path="staff" element={<Staff />} />
            <Route path="organisation" element={<OrgUnits />} />
            <Route path="imports" element={<BulkImport />} />
            <Route path="ingestion" element={<DataIngestion />} />
            <Route path="roles" element={<RolesPermissions />} />
            <Route path="roles/new" element={<RoleEditor mode="new" />} />
            <Route path="roles/:id" element={<RoleEditor mode="view" />} />
            <Route path="roles/:id/edit" element={<RoleEditor mode="edit" />} />
            <Route path="withdrawals" element={<WithdrawalTracking />} />
            <Route path="data-principals" element={<DataPrincipals />} />
            <Route path="principals" element={<DataPrincipals />} />
            <Route path="purposes" element={<Purposes />} />
            <Route path="notices" element={<Notices />} />
            <Route path="notices/:id" element={<NoticeEditor />} />
            <Route path="campaigns" element={<Campaigns />} />
            <Route path="my-tasks" element={<AdminTasks />} />
            <Route path="reports" element={<Reports />} />
            <Route path="retention" element={<Retention />} />
            <Route path="connectors" element={<DataConnectors />} />
            <Route path="mapping-approvals" element={<MappingApprovals />} />
            <Route path="connectors/new" element={<DataSourceNew />} />
            <Route path="connectors/inventory" element={<ConnectorInventory />} />
            <Route path="admin" element={<AdminProfile />} />
            <Route path="grievances" element={<GrievanceList />} />
            <Route path="grievances/:id" element={<GrievanceDetail />} />
            <Route path="dpia" element={<DpiaList />} />
            <Route path="dpia/new" element={<DpiaForm />} />
            <Route path="dpia/:id" element={<DpiaDetail />} />
            <Route path="rights-requests/:id" element={<PrivacyRequestDetail />} />
            <Route path="audit" element={<AuditTrail />} />
            <Route path="breach" element={<BreachManagement />} />
            <Route path="consent" element={<ConsentManagement />} />
            <Route path="inventory" element={<DataInventory />} />
            <Route path="notice" element={<NoticeBuilder />} />
            <Route path="rights-requests" element={<PrivacyRequests />} />
            <Route path="checklist" element={<ComplianceChecklist />} />
            <Route path="rules" element={<RulesActs />} />
            <Route path="dsar" element={<Navigate to="/dashboard/rights-requests" replace />} />
            <Route path="rights" element={<Navigate to="/dashboard/rights-requests" replace />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Route>
        </Route>
    );
}