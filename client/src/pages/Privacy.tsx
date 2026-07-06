export default function Privacy() {
  return (
    <div className="min-h-screen bg-white dark:bg-gray-950">
      <div className="max-w-3xl mx-auto px-6 py-12">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">Privacy Policy</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-10">Last updated: April 4, 2026</p>

        <section className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">Overview</h2>
          <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
            Knock ("we," "us," or "our") is a social calendar app that helps people get together in real life. We take your privacy seriously and are committed to protecting your personal information.
          </p>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">Information We Collect</h2>
          <p className="text-gray-700 dark:text-gray-300 mb-3">When you use Knock, we collect the following information:</p>
          <ul className="list-disc pl-6 space-y-2 text-gray-700 dark:text-gray-300">
            <li><span className="font-medium">Account Information:</span> Your name, email address, username, and profile photo when you sign up via email, Google, or Apple.</li>
            <li><span className="font-medium">Calendar Data:</span> Events and availability you choose to add to your Knock calendar.</li>
            <li><span className="font-medium">Friend Connections:</span> The friends and groups you connect with on Knock.</li>
            <li><span className="font-medium">Location Data:</span> Your approximate location, used only to show local events and activities happening in your area. We do not store or share your precise location.</li>
            <li><span className="font-medium">Usage Data:</span> Basic information about how you use the app to help us improve it.</li>
          </ul>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">How We Use Your Information</h2>
          <p className="text-gray-700 dark:text-gray-300 mb-3">We use your information to:</p>
          <ul className="list-disc pl-6 space-y-2 text-gray-700 dark:text-gray-300">
            <li>Create and manage your Knock account</li>
            <li>Display your calendar and availability to friends you choose</li>
            <li>Enable you to connect and make plans with friends</li>
            <li>Show local events happening in your area based on your location</li>
            <li>Send you notifications when a friend knocks on your door, invites you to an event, or marks themselves as available</li>
            <li>Improve and maintain the Knock app</li>
          </ul>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">Push Notifications</h2>
          <p className="text-gray-700 dark:text-gray-300 mb-3">Knock uses push notifications to alert you when:</p>
          <ul className="list-disc pl-6 space-y-2 text-gray-700 dark:text-gray-300">
            <li>A friend knocks on your door to hang out</li>
            <li>A friend invites you to an event</li>
            <li>A friend marks themselves as available</li>
          </ul>
          <p className="text-gray-700 dark:text-gray-300 mt-3">
            You can disable notifications at any time in your device Settings.
          </p>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">Location</h2>
          <p className="text-gray-700 dark:text-gray-300">
            Knock requests access to your location to show local events and activities in your area. Your location is not stored on our servers or shared with third parties. You can disable location access at any time in your device Settings.
          </p>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">Information Sharing</h2>
          <ul className="list-disc pl-6 space-y-2 text-gray-700 dark:text-gray-300">
            <li>We only share your information with friends you explicitly connect with on Knock</li>
            <li>We do not sell your personal information to third parties</li>
            <li>We do not share your data with advertisers</li>
          </ul>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">Data Storage</h2>
          <p className="text-gray-700 dark:text-gray-300">
            Your data is stored securely on our servers. We use industry-standard security measures to protect your information.
          </p>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">Your Choices</h2>
          <ul className="list-disc pl-6 space-y-2 text-gray-700 dark:text-gray-300">
            <li>You control which friends can see your calendar and availability</li>
            <li>You can delete your account at any time by contacting us at <a href="mailto:knockcalendarapp@gmail.com" className="text-orange-500 hover:underline">knockcalendarapp@gmail.com</a></li>
            <li>You can remove friends at any time</li>
            <li>You can disable location access or notifications in your device Settings at any time</li>
          </ul>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">Children's Privacy</h2>
          <p className="text-gray-700 dark:text-gray-300">
            Knock is not intended for children under the age of 13. We do not knowingly collect personal information from children under 13.
          </p>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">Third-Party Services</h2>
          <p className="text-gray-700 dark:text-gray-300 mb-3">
            Knock uses Google and Apple for authentication, and supports sign-in via email one-time passcode. Third-party privacy policies apply to their respective login processes:
          </p>
          <ul className="list-disc pl-6 space-y-2 text-gray-700 dark:text-gray-300 mb-3">
            <li>
              <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" className="text-orange-500 hover:underline">Google Privacy Policy</a>
            </li>
            <li>
              <a href="https://www.apple.com/legal/privacy" target="_blank" rel="noopener noreferrer" className="text-orange-500 hover:underline">Apple Privacy Policy</a>
            </li>
          </ul>
          <p className="text-gray-700 dark:text-gray-300">
            Knock uses third-party APIs to display local events in your area. No personally identifiable information is shared with these services.
          </p>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">Changes to This Policy</h2>
          <p className="text-gray-700 dark:text-gray-300">
            We may update this privacy policy from time to time. We will notify users of any significant changes.
          </p>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">Contact Us</h2>
          <p className="text-gray-700 dark:text-gray-300">
            If you have any questions about this privacy policy, please contact us at:{" "}
            <a href="mailto:knockcalendarapp@gmail.com" className="text-orange-500 hover:underline">knockcalendarapp@gmail.com</a>
          </p>
        </section>
      </div>
    </div>
  );
}
