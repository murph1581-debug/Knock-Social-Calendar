export default function ChildSafety() {
  return (
    <div className="min-h-screen bg-white dark:bg-gray-950">
      <div className="max-w-3xl mx-auto px-6 py-12">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2" data-testid="text-child-safety-title">Child Safety Standards</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-10">Last updated: July 6, 2026</p>

        <section className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">Our Commitment</h2>
          <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
            Knock is committed to providing a safe environment for all users. We have zero tolerance for child sexual abuse material (CSAM) and child sexual exploitation of any kind. Any content, behavior, or activity that sexualizes, exploits, or endangers children is strictly prohibited on Knock.
          </p>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">Prohibited Content and Behavior</h2>
          <p className="text-gray-700 dark:text-gray-300 mb-3">The following are strictly prohibited on Knock:</p>
          <ul className="list-disc pl-6 space-y-2 text-gray-700 dark:text-gray-300">
            <li>Child sexual abuse material (CSAM) in any form, including images, videos, text, or links</li>
            <li>Grooming, sexual extortion, or any predatory behavior directed at minors</li>
            <li>Content that sexualizes minors in any way</li>
            <li>Using Knock to arrange meetings or contact with minors for exploitative purposes</li>
            <li>Trafficking or facilitating the exploitation of children</li>
          </ul>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">Enforcement</h2>
          <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
            Violations of these standards result in immediate account termination and removal of the offending content. Where required or appropriate, we report violations to the National Center for Missing &amp; Exploited Children (NCMEC) and cooperate with law enforcement investigations.
          </p>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">How to Report Concerns</h2>
          <p className="text-gray-700 dark:text-gray-300 mb-3">
            If you encounter content or behavior on Knock that violates these standards, or if you have any concerns about child safety on our platform, please report it immediately:
          </p>
          <ul className="list-disc pl-6 space-y-2 text-gray-700 dark:text-gray-300">
            <li>
              Email us at <a href="mailto:knockcalendarapp@gmail.com" className="text-orange-500 hover:underline" data-testid="link-child-safety-email">knockcalendarapp@gmail.com</a> with the subject line "Child Safety Report"
            </li>
            <li>Include as much detail as possible, such as the username involved and a description of the content or behavior</li>
          </ul>
          <p className="text-gray-700 dark:text-gray-300 mt-3">
            We review all child safety reports promptly and take appropriate action, including content removal, account termination, and reporting to authorities.
          </p>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">Reporting to Authorities</h2>
          <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
            If you believe a child is in immediate danger, contact your local law enforcement right away. You can also report child sexual exploitation to the National Center for Missing &amp; Exploited Children (NCMEC) at{" "}
            <a href="https://report.cybertip.org" target="_blank" rel="noopener noreferrer" className="text-orange-500 hover:underline" data-testid="link-cybertip">report.cybertip.org</a>.
          </p>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">Compliance</h2>
          <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
            Knock complies with applicable child safety laws and regulations, including reporting obligations under U.S. law. These standards apply to all users and all content on the Knock platform.
          </p>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">Contact</h2>
          <p className="text-gray-700 dark:text-gray-300">
            For questions about these Child Safety Standards, contact us at{" "}
            <a href="mailto:knockcalendarapp@gmail.com" className="text-orange-500 hover:underline">knockcalendarapp@gmail.com</a>.
          </p>
        </section>
      </div>
    </div>
  );
}
