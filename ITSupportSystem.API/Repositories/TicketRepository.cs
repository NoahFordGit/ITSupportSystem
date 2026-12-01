using Microsoft.EntityFrameworkCore;
using ITSupportSystem.Core.Entities;
using ITSupportSystem.API.Data;
using ITSupportSystem.Core.Interfaces;

namespace ITSupportSystem.API.Repositories;

public class TicketRepository(ApplicationDbContext context) : ITicketRepository
{

    // DbContext setup
    private readonly ApplicationDbContext _context = context;


    // Create ticket method 
    public async Task<Ticket> CreateAsync(Ticket ticket)
    {
        _context.Tickets.Add(ticket);
        await _context.SaveChangesAsync();
        return ticket;
    } // End method


    // ReadAll tickets method
    public async Task<IEnumerable<Ticket>> ReadAllAsync()
    {
        return await _context.Tickets
            .ToListAsync();
    } // End method


    // Read(one) ticket method
    public async Task<Ticket?> ReadAsync(int TicketId)
    {
        return await _context.Tickets
            .FirstOrDefaultAsync(t => t.TicketId == TicketId);
    } // End method

    public async Task<IEnumerable<Ticket>> ReadByUserAsync(string UserId)
    {
        return await _context.Tickets
            .Where(t => t.UserId == UserId)
            .ToListAsync();
    }
    
    // Update ticket method
    public async Task<Ticket?> UpdateAsync(Ticket ticket)
    {
        var existing = await _context.Tickets.FindAsync(ticket.TicketId);
        if (existing == null)
        {
            return null;
        } // End if

        existing.Title = ticket.Title;
        existing.Description = ticket.Description;
        existing.Priority = ticket.Priority;
        existing.Status = ticket.Status;
        existing.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
        return existing;

    } // End method


    // Save the status transition and its history entry together.
    public async Task<bool> UpdateStatusAsync(int ticketId, Status status, string userId)
    {
        await using var transaction = await _context.Database.BeginTransactionAsync();
        var ticket = await _context.Tickets.FindAsync(ticketId);
        if (ticket is null)
            return false;

        // A repeated request for the same status does not create a second entry.
        if (ticket.Status != status)
        {
            var changedOn = DateTime.UtcNow;
            _context.Logs.Add(new Log
            {
                TicketId = ticketId,
                UserId = userId,
                LoggedOn = changedOn,
                LogAction = "Status changed",
                Description = $"Status changed from {ticket.Status} to {status}."
            });

            ticket.Status = status;
            ticket.UpdatedAt = changedOn;
            await _context.SaveChangesAsync();
        } // End if

        await transaction.CommitAsync();
        return true;
    } // End method

    // Claim and log the ticket together. The conditional update prevents two staff members from claiming it.
    public async Task<bool> ClaimAsync(int ticketId, string userId)
    {
        await using var transaction = await _context.Database.BeginTransactionAsync();
        var claimedOn = DateTime.UtcNow;
        var updated = await _context.Tickets
            .Where(ticket => ticket.TicketId == ticketId && ticket.AssignedToUserId == null
                && ticket.Status != Status.Resolved && ticket.Status != Status.Closed)
            .ExecuteUpdateAsync(update => update
                .SetProperty(ticket => ticket.AssignedToUserId, userId)
                .SetProperty(ticket => ticket.UpdatedAt, claimedOn));

        // A retry from the assignee succeeds without adding another history entry.
        if (updated == 0)
            return await _context.Tickets.AnyAsync(ticket => ticket.TicketId == ticketId
                && ticket.AssignedToUserId == userId);

        _context.Logs.Add(new Log
        {
            TicketId = ticketId,
            UserId = userId,
            LoggedOn = claimedOn,
            LogAction = "Ticket claimed",
            Description = "Ticket assigned to the staff member who claimed it."
        });
        await _context.SaveChangesAsync();
        await transaction.CommitAsync();
        return true;
    } // End method

    // Delete ticket method
    public async Task<bool> DeleteAsync(Ticket ticket)
    {
        var existing = await _context.Tickets.FindAsync(ticket.TicketId);
        if (existing == null)
        {
            return false;
        } // End if

        _context.Tickets.Remove(existing);
        await _context.SaveChangesAsync();
        return true;
    } // End method

} // End class
