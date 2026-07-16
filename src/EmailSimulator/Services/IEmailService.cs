using EmailSimulator.DTOs;

namespace EmailSimulator.Services;

public interface IEmailService
{
    Task<Guid> ReceiveEmailAsync(EmailReceiveDto dto);
    Task<List<EmailListItemDto>> GetEmailsAsync();
    Task<EmailDetailDto?> GetEmailByIdAsync(Guid id);
    Task<int> ClearEmailsAsync();
}
