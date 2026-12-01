import { Outlet } from "react-router";
import { AuthProvider } from "./features/auth/auth.provider.jsx";
import { InterviewProvider } from "./features/interview/interview.provider.jsx";

export default function RootLayout() {
  return (
    <AuthProvider>
      <InterviewProvider>
        <Outlet />
      </InterviewProvider>
    </AuthProvider>
  );
}
