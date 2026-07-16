using Microsoft.AspNetCore.Mvc;
using EmailSimulator.DTOs;
using EmailSimulator.Services;

namespace EmailSimulator.Controllers.Api;

[ApiController]
[Route("api/email")]
public class EmailApiController : ControllerBase
{
    private readonly IEmailService _emailService;

    public EmailApiController(IEmailService emailService)
    {
        _emailService = emailService;
    }

    [HttpPost("receive")]
    public async Task<IActionResult> ReceiveEmail([FromBody] EmailReceiveDto dto)
    {
        if (string.IsNullOrEmpty(dto.Subject) || string.IsNullOrEmpty(dto.BodyHtml))
        {
            return BadRequest(new { error = "Subject and BodyHtml are required" });
        }

        var emailId = await _emailService.ReceiveEmailAsync(dto);
        return Ok(new { emailId, status = "received" });
    }

    [HttpGet("list")]
    public async Task<IActionResult> GetEmails()
    {
        var emails = await _emailService.GetEmailsAsync();
        return Ok(emails);
    }

    [HttpGet("{id}")]
    public async Task<IActionResult> GetEmail(Guid id)
    {
        var email = await _emailService.GetEmailByIdAsync(id);

        if (email == null)
        {
            return NotFound(new { error = "Email not found" });
        }

        return Ok(email);
    }

    [HttpDelete("clear")]
    public async Task<IActionResult> ClearEmails()
    {
        var deleted = await _emailService.ClearEmailsAsync();
        return Ok(new { status = "cleared", deleted });
    }
}
