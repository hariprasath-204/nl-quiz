import { quizConfig } from "./quiz-config";

export { quizConfig };

export const siteConfig = {
  name: quizConfig.eventName,
  edition: "2k26",
  tagline: quizConfig.concept,
  institution: quizConfig.institution,
  department: quizConfig.department,
  location: quizConfig.location,
  durationMinutes: 120,
  teamSize: 2,
  maxTeams: 34,
  onePcRule: true,
  contact: {
    convenor: "Dr. P. Murugesan, Head & Associate Professor",
    studentCoordinators: [
      { name: "K. R. Hariharan", phone: "+91 98421 55678", email: "hari.quiz@anjac.ac.in" },
      { name: "S. Priya Dharshini", phone: "+91 94432 99821", email: "priya.quiz@anjac.ac.in" }
    ],
    email: "mca.quiz@anjac.ac.in",
    website: "https://anjac.ac.in"
  },
  starterCode: {
    cpp: `#include <iostream>
using namespace std;

int main() {
    // Write your solution here
    return 0;
}
`,
    java: `public class Main {
    public static void main(String[] args) {
        // Write your solution here
    }
}
`
  }
};
