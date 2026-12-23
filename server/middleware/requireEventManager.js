const { findManagedEvent } = require("../services/eventAccess");

/** Use after authenticateUser. Loads the event into req.event if the user may manage it. */
const requireEventManager = (getEventId = (req) => req.params.eventId) => async (req, _res, next) => {
  req.event = await findManagedEvent(getEventId(req), req.user);
  next();
};

module.exports = requireEventManager;
