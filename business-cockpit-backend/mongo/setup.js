// Runs in the container mongo-setup after MongoDB answers. Every step checks first, so a second
// run changes nothing.

try {
  rs.status();
} catch (notInitiated) {
  // The member's name is the name of the service in the compose network. The application connects
  // from outside with directConnection=true, so it never needs to resolve this name.
  rs.initiate({ _id: 'rs-business-cockpit', members: [{ _id: 0, host: 'mongo:27017' }] });
}

// A user can be created only on the primary, and the new set needs a moment to elect it.
for (let attempt = 0; !db.hello().isWritablePrimary; attempt++) {
  if (attempt === 60) {
    throw new Error('The replica set elected no primary within 30 seconds.');
  }
  sleep(500);
}

const cockpitDatabase = db.getSiblingDB('business-cockpit');
if (cockpitDatabase.getUser('business-cockpit') === null) {
  cockpitDatabase.createUser({
    user: 'business-cockpit',
    pwd: 'business-cockpit',
    roles: [{ role: 'dbOwner', db: 'business-cockpit' }],
  });
}
print('MongoDB is a replica set with the database user business-cockpit.');
