namespace EmailSimulator.DTOs;

public class EmailListItemDto
{
    public Guid Id { get; set; }
    public string From { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;
    public DateTime ReceivedAt { get; set; }
}
