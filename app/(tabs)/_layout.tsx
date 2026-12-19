import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Platform } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { HapticTab } from "@/components/haptic-tab";
import { Flora } from "@/components/flora-ui";

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const bottomPadding = Platform.OS === "web" ? 12 : Math.max(insets.bottom, 8);
  const tabBarHeight = 56 + bottomPadding;

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Flora.green,
        tabBarInactiveTintColor: Flora.dim,
        headerShown: false,
        tabBarButton: HapticTab,
        tabBarStyle: {
          paddingTop: 8,
          paddingBottom: bottomPadding,
          height: tabBarHeight,
          backgroundColor: Flora.bg,
          borderTopColor: Flora.line,
          borderTopWidth: 1,
          elevation: 0,
        },
        tabBarLabelStyle: { fontSize: 9, fontWeight: "700", letterSpacing: 0.2 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Scan",
          tabBarIcon: ({ color }) => <MaterialIcons size={22} name="center-focus-strong" color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="gallery"
        options={{
          title: "Galerie",
          tabBarIcon: ({ color }) => <MaterialIcons size={22} name="photo-library" color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="journal"
        options={{
          title: "Journal",
          tabBarIcon: ({ color }) => <MaterialIcons size={22} name="timeline" color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="community"
        options={{
          title: "Wissen",
          tabBarIcon: ({ color }) => <MaterialIcons size={22} name="menu-book" color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Setup",
          tabBarIcon: ({ color }) => <MaterialIcons size={22} name="tune" color={color as string} />,
        }}
      />
    </Tabs>
  );
}
