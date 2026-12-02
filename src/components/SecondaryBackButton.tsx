import React from "react";
import { View } from "react-native";
import { space } from "../theme/presentation";
import { OrganizationButton } from "./organization/OrganizationUI";

export function SecondaryBackButton({ onPress }: { onPress(): void }) {
  return <View style={{ marginStart: space.xs, marginEnd: space.xs }}>
    <OrganizationButton label="Volver" icon="arrow-back" iconSize={24} iconOnly variant="quiet" onPress={onPress} />
  </View>;
}
