const remote = Object.freeze({ developmentEnabled: false, productionEnabled: false });

// Each runtime remains closed until its own transport has been validated.
export function mangaDexAvailability(_platform?: string) {
  return remote;
}
