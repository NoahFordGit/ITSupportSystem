using ITSupportSystem.Core.Entities;

namespace ITSupportSystem.Core.DTOs.Comments;

public record CommentResponse
{
    public int CommentId {get; set;}

    public string Content {get; set;} = string.Empty;

    public DateTime CreatedOn {get; set;}

    // Ticket field
    public int TicketId {get; set;}

    // User ID for ownership checks and display name for the comment list.
    public string UserId {get; set;} = string.Empty;
    public string? AuthorName { get; set; }

    public static CommentResponse FromComment(Comment comment) => new()
    {
        CommentId = comment.CommentId,
        Content = comment.Content,
        CreatedOn = comment.CreatedOn,
        TicketId = comment.TicketId,
        UserId = comment.UserId,
        AuthorName = comment.User?.DisplayName
    }; // End static

} // End record
