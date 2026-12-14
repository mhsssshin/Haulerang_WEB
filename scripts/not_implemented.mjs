// Placeholder for npm scripts whose task card is not done yet: prints which card adds it and exits 0.
const [name = 'command', task = 'a later task'] = process.argv.slice(2);
console.log(`${name}: not implemented yet (added by ${task}, see docs/MILESTONES.md)`);
