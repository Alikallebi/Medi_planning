using Microsoft.EntityFrameworkCore;
using System;

namespace Backend.Workflow
{
    public class WorkflowDbContext : DbContext
    {
        public WorkflowDbContext(DbContextOptions<WorkflowDbContext> options) : base(options) { }

        public DbSet<WorkflowNotification> Notifications { get; set; }
    }
}
