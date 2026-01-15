/**
 * Generated from OpenVerifiable User Registration.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

/**
 * A credential that records a user registration event using Schema.org RegisterAction and Person types for maximum interoperability.
 */
export interface OpenVerifiableUserRegistration {
  "@context": string;
  credentialSubject: {
    /**
     * The unique identifier for the user registration event.
     */
    id: string;
    /**
     * The registration action following Schema.org RegisterAction specification.
     */
    "schema:RegisterAction": {
      "@type": "RegisterAction";
      /**
       * The person performing the registration action.
       */
      "schema:agent":
        | string
        | {
            "@type": "Person";
            "schema:@id": string;
            /**
             * Full name of the person.
             */
            "schema:name"?: string;
            /**
             * Email address of the person.
             */
            "schema:email"?: string;
            "schema:identifier"?: {
              "schema:propertyID": string;
              "schema:value": string;
            };
            "schema:address"?: {
              "schema:addressCountry"?: string;
              "schema:addressLocality"?: string;
              "schema:addressRegion"?: string;
            };
          };
      /**
       * The service or platform being registered for.
       */
      "schema:object": {
        /**
         * The type of service being registered for.
         */
        "@type": "Service" | "WebSite" | "SoftwareApplication";
        /**
         * Name of the service or platform.
         */
        "schema:name": string;
        /**
         * URL of the service.
         */
        "schema:url"?: string;
        "schema:identifier"?: {
          "schema:propertyID": string;
          "schema:value": string;
        };
      };
      /**
       * The registration endpoint.
       */
      "schema:target"?: {
        "@type": "EntryPoint";
        /**
         * URL template for the registration endpoint.
         */
        "schema:urlTemplate"?: string;
        /**
         * Name of the registration endpoint.
         */
        "schema:name"?: string;
      };
      /**
       * When the registration action began.
       */
      "schema:startTime"?: string;
      /**
       * When the registration action completed.
       */
      "schema:endTime"?: string;
      /**
       * Status of the registration action.
       */
      "schema:actionStatus":
        | "ActiveActionStatus"
        | "CompletedActionStatus"
        | "FailedActionStatus"
        | "PotentialActionStatus";
      /**
       * The registered user as a Person object.
       */
      "schema:result"?: {
        "@type": "Person";
        /**
         * Reference to the registered user.
         */
        "schema:@id": string;
        /**
         * Name of the registered user.
         */
        "schema:name"?: string;
        /**
         * Email of the registered user.
         */
        "schema:email"?: string;
        "schema:identifier"?: {
          "schema:propertyID": string;
          "schema:value": string;
        };
        /**
         * Account identifier for the registered user.
         */
        "schema:accountId"?: string;
        /**
         * Username chosen by the registrant.
         */
        "schema:username"?: string;
      };
      /**
       * Error information if registration failed.
       */
      "schema:error"?: {
        "@type": "Thing";
        /**
         * Name of the error.
         */
        "schema:name"?: string;
        /**
         * Description of the error.
         */
        "schema:description"?: string;
      };
      /**
       * The tool or application used for registration.
       */
      "schema:instrument"?: {
        /**
         * The application or website used for registration.
         */
        "@type": "SoftwareApplication" | "WebSite";
        /**
         * Name of the registration tool.
         */
        "schema:name"?: string;
        /**
         * URL of the registration tool.
         */
        "schema:url"?: string;
      };
      /**
       * Geographic location of the registration.
       */
      "schema:location"?: {
        /**
         * Location where registration occurred.
         */
        "@type": "Place" | "PostalAddress";
        "schema:addressCountry"?: string;
        "schema:addressLocality"?: string;
        "schema:addressRegion"?: string;
      };
    };
    /**
     * Structured identifier for the registration event.
     */
    "schema:identifier"?: {
      "schema:propertyID": string;
      "schema:value": string;
    };
  };
}
