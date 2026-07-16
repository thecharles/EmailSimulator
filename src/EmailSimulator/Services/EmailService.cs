using Microsoft.EntityFrameworkCore;
using EmailSimulator.Data;
using EmailSimulator.DTOs;
using EmailSimulator.Models;

namespace EmailSimulator.Services;

public class EmailService : IEmailService
{
    private const string DefaultFrom = "noreply@w1salon.local";

    private readonly SimulatorDbContext _context;
    private readonly ILogger<EmailService> _logger;

    public EmailService(SimulatorDbContext context, ILogger<EmailService> logger)
    {
        _context = context;
        _logger = logger;
    }

    public async Task<Guid> ReceiveEmailAsync(EmailReceiveDto dto)
    {
        var email = new EmailMessage
        {
            Id = Guid.NewGuid(),
            From = string.IsNullOrWhiteSpace(dto.From) ? DefaultFrom : dto.From,
            To = dto.To,
            Cc = string.Join(", ", dto.Cc),
            Subject = dto.Subject,
            BodyHtml = dto.BodyHtml,
            ReceivedAt = DateTime.UtcNow
        };

        _context.EmailMessages.Add(email);
        await _context.SaveChangesAsync();

        _logger.LogInformation("Received email to {To} with subject {Subject}", email.To, email.Subject);

        return email.Id;
    }

    public async Task<List<EmailListItemDto>> GetEmailsAsync()
    {
        return await _context.EmailMessages
            .OrderByDescending(e => e.ReceivedAt)
            .Select(e => new EmailListItemDto
            {
                Id = e.Id,
                From = e.From,
                Subject = e.Subject,
                ReceivedAt = e.ReceivedAt
            })
            .ToListAsync();
    }

    public async Task<EmailDetailDto?> GetEmailByIdAsync(Guid id)
    {
        var email = await _context.EmailMessages.FirstOrDefaultAsync(e => e.Id == id);

        if (email == null)
        {
            return null;
        }

        return new EmailDetailDto
        {
            Id = email.Id,
            From = email.From,
            To = email.To,
            Cc = email.Cc,
            Subject = email.Subject,
            BodyHtml = email.BodyHtml,
            ReceivedAt = email.ReceivedAt
        };
    }

    public async Task<int> ClearEmailsAsync()
    {
        var emails = await _context.EmailMessages.ToListAsync();
        _context.EmailMessages.RemoveRange(emails);
        await _context.SaveChangesAsync();

        _logger.LogInformation("Cleared {Count} emails", emails.Count);

        return emails.Count;
    }
}
