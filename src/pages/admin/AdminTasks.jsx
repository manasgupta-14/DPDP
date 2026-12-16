import { useState } from "react";
import MappingTasks from "../../components/admin/connector/MappingTasks.jsx";
import TasksBoard from "../../components/user/TasksBoard.jsx";

export default function AdminTasks() {
    const [mappingCount, setMappingCount] = useState(0);
    return (
        <div className="mx-auto max-w-4xl space-y-6" style={{ animation: "pg-rise .6s ease-out both" }}>
            <div>
                <h1 className="text-[26px] font-bold tracking-tight text-ink sm:text-[28px]">My Tasks</h1>
                <p className="mt-1 text-sm text-ink-3">Mapping approvals waiting for you, and active campaigns sent to you: to everyone, to your role, or to you by name.</p>
            </div>
            <MappingTasks onCount={setMappingCount} />
            <TasksBoard hideEmpty={mappingCount > 0} />
        </div>
    );
}