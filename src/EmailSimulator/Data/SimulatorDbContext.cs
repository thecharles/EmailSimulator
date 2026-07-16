using Microsoft.EntityFrameworkCore;
using EmailSimulator.Models;

namespace EmailSimulator.Data;

public class SimulatorDbContext : DbContext
{
    public SimulatorDbContext(DbContextOptions<SimulatorDbContext> options) : base(options)
    {
    }

    public DbSet<EmailMessage> EmailMessages => Set<EmailMessage>();
}
