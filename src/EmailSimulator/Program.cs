using Microsoft.EntityFrameworkCore;
using EmailSimulator.Data;
using EmailSimulator.Services;

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.
builder.Services.AddControllersWithViews();

// Configure in-memory database
builder.Services.AddDbContext<SimulatorDbContext>(options =>
    options.UseInMemoryDatabase("EmailSimulator"));

// Register services
builder.Services.AddScoped<IEmailService, EmailService>();

var app = builder.Build();

// Configure the HTTP request pipeline.
if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/Home/Error");
}
app.UseStaticFiles();

// Liveness probe for DigitalOcean App Platform.
app.MapGet("/healthz", () => Results.Ok("ok"));

app.UseRouting();

app.UseAuthorization();

app.MapControllerRoute(
    name: "default",
    pattern: "{controller=Home}/{action=Index}/{id?}");

app.Run();
