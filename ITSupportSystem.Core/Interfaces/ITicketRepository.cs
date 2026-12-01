using ITSupportSystem.Core.Entities;

namespace ITSupportSystem.Core.Interfaces;

public interface ITicketRepository
{
    Task<IEnumerable<Ticket>> ReadAllAsync();
    Task<Ticket?> ReadAsync(int TicketId);
    Task<IEnumerable<Ticket>> ReadByUserAsync(string UserId);
    Task<Ticket> CreateAsync(Ticket ticket);
    Task<Ticket?> UpdateAsync(Ticket ticket);
    // Save a status change and record the actor in the ticket history.
    Task<bool> UpdateStatusAsync(int ticketId, Status status, string userId);
    // Assign an active, unclaimed ticket to the caller and record the claim.
    Task<bool> ClaimAsync(int ticketId, string userId);
    Task<bool> DeleteAsync(Ticket ticket);
} // End interface
