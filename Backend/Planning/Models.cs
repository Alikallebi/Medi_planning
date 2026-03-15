namespace Backend.Planning;

public sealed class PlanningAssignment
{
    public string Id { get; set; } = string.Empty;
    public string PersonnelId { get; set; } = string.Empty;
    public int Day { get; set; }
    public string ShiftType { get; set; } = "jour";
    public string? PosteId { get; set; }
    public string? PosteLabel { get; set; }
    public string? StartTime { get; set; }
    public string? EndTime { get; set; }
    public string? Note { get; set; }
    public DateTime? CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }
}

public sealed class PersonnelInfo
{
    public string Id { get; set; } = string.Empty;
    public string Nom { get; set; } = string.Empty;
    public string Prenom { get; set; } = string.Empty;
    public string Poste { get; set; } = "Personnel";
    public string? Specialite { get; set; }
}

public sealed class PlanningRule
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Type { get; set; } = string.Empty;
    public object? Value { get; set; }
    public bool Active { get; set; }
}

public sealed class PlanningConflict
{
    public string Id { get; set; } = string.Empty;
    public string Type { get; set; } = "double_affectation";
    public string Description { get; set; } = string.Empty;
    public string Severity { get; set; } = "warning";
    public List<string> Assignments { get; set; } = [];
    public string? PersonnelId { get; set; }
    public int? Day { get; set; }
    public string? SuggestedFix { get; set; }
    public string? Details { get; set; }
}

public sealed class PlanningVersion
{
    public string Id { get; set; } = string.Empty;
    /// <summary>Alias for Id (GUID from version_id column)</summary>
    public string VersionId { get; set; } = string.Empty;
    public string? FileName { get; set; }
    public string ServiceId { get; set; } = string.Empty;
    public DateTime PeriodStart { get; set; }
    public DateTime PeriodEnd { get; set; }
    public string VersionLabel { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
    public string Author { get; set; } = "Gestionnaire";
    public int AssignmentsCount { get; set; }
    public string? Comment { get; set; }
}

public sealed class PlanningHistoryEntry
{
    public string Id { get; set; } = string.Empty;
    public DateTime At { get; set; }
    public string Author { get; set; } = "Système";
    public string Action { get; set; } = string.Empty;
    public string Details { get; set; } = string.Empty;
}

public sealed class PlanningData
{
    public string Id { get; set; } = string.Empty;
    public string ServiceId { get; set; } = string.Empty;
    public string ServiceName { get; set; } = string.Empty;
    public DateTime WeekStart { get; set; }
    public DateTime WeekEnd { get; set; }
    public string? WorkflowStatus { get; set; }
    public int? WorkflowId { get; set; }
    public int? WeekWorkflowId { get; set; }
    public bool CanSubmit { get; set; } = true;
    public string? SubmittedBy { get; set; }
    public DateTime? SubmittedAt { get; set; }
    public List<PlanningAssignment> Assignments { get; set; } = [];
    public List<PersonnelInfo> Personnel { get; set; } = [];
    public List<PlanningRule> Rules { get; set; } = [];
    public List<PlanningConflict> Conflicts { get; set; } = [];
    public List<PlanningHistoryEntry> History { get; set; } = [];
}

public sealed class SaveAssignmentRequest
{
    public string ServiceId { get; set; } = string.Empty;
    public string? ServiceName { get; set; }
    public DateTime WeekStart { get; set; }
    public DateTime? WeekEnd { get; set; }
    public PlanningAssignment Assignment { get; set; } = new();
}

public sealed class ReplaceAssignmentsRequest
{
    public string ServiceId { get; set; } = string.Empty;
    public string? ServiceName { get; set; }
    public DateTime WeekStart { get; set; }
    public DateTime? WeekEnd { get; set; }
    public List<PlanningAssignment> Assignments { get; set; } = [];
}

public sealed class ValidatePlanningRequest
{
    public string ServiceId { get; set; } = string.Empty;
    public string? ServiceName { get; set; }
    public DateTime WeekStart { get; set; }
    public DateTime? WeekEnd { get; set; }
    public List<PlanningAssignment>? Assignments { get; set; }
}

public sealed class SavePlanningVersionRequest
{
    public string ServiceId { get; set; } = string.Empty;
    public string? ServiceName { get; set; }
    public DateTime WeekStart { get; set; }
    public DateTime? WeekEnd { get; set; }
    public string? Author { get; set; }
    public string? Comment { get; set; }
    public int AssignmentsCount { get; set; }
}

public sealed class PlanningOverviewRow
{
    public string PlanningId { get; set; } = string.Empty;
    public int PlanningWeekId { get; set; }
    public string ServiceId { get; set; } = string.Empty;
    public string ServiceName { get; set; } = string.Empty;
    public DateTime WeekStart { get; set; }
    public DateTime WeekEnd { get; set; }
    public int? DbAssignmentPk { get; set; }
    public string? AssignmentId { get; set; }
    public string? PersonnelId { get; set; }
    public int? DayIndex { get; set; }
    public string? ShiftType { get; set; }
    public string? PosteId { get; set; }
    public string? PosteLabel { get; set; }
    public string? StartTime { get; set; }
    public string? EndTime { get; set; }
    public string? Note { get; set; }
    public DateTime? CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }
}
