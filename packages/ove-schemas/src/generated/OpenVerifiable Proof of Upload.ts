/**
 * Generated from OpenVerifiable Proof of Upload.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

/**
 * A credential that attests that a given content item was uploaded to a specific storage location at a specific time using Schema.org standards.
 */
export interface OpenVerifiableProofOfUpload {
  "@context": string;
  credentialSubject: {
    /**
     * Identifier of the uploaded content (e.g., CID, URI).
     */
    id: string;
    /**
     * Structured identifier containing the upload hash.
     */
    "schema:identifier": {
      "schema:propertyID": string;
      "schema:value": string;
    };
    /**
     * Timestamp of the upload event.
     */
    "schema:uploadDate": string;
    /**
     * Entity that performed the upload.
     */
    "schema:agent"?:
      | string
      | {
          "@type": "Person" | "Organization";
          "schema:@id": string;
          /**
           * Name of the uploader.
           */
          "schema:name"?: string;
          "schema:identifier"?: {
            "schema:propertyID": string;
            "schema:value": string;
          };
        };
    /**
     * Public or internal URL where the uploaded file can be fetched.
     */
    "schema:contentUrl"?: string;
    /**
     * MIME type of the uploaded file.
     */
    "schema:encodingFormat"?: string;
    /**
     * Size of the file (human readable).
     */
    "schema:contentSize"?: string;
    /**
     * Name of the uploaded file.
     */
    "schema:name"?: string;
    /**
     * Description of the uploaded content.
     */
    "schema:description"?: string;
    /**
     * When the content was originally created.
     */
    "schema:dateCreated"?: string;
    /**
     * When the content was last modified before upload.
     */
    "schema:dateModified"?: string;
    /**
     * Optional Schema.org CreateAction context for the upload process.
     */
    "schema:uploadAction"?: {
      "@type": "CreateAction";
      /**
       * The person or organization performing the upload.
       */
      "schema:agent":
        | string
        | {
            "@type": "Person" | "Organization";
            "schema:@id": string;
            /**
             * Name of the uploader.
             */
            "schema:name"?: string;
            "schema:identifier"?: {
              "schema:propertyID": string;
              "schema:value": string;
            };
          };
      /**
       * The content being uploaded.
       */
      "schema:object": string;
      /**
       * The upload endpoint or service.
       */
      "schema:target"?: string;
      /**
       * When the upload began.
       */
      "schema:startTime"?: string;
      /**
       * When the upload completed.
       */
      "schema:endTime"?: string;
      /**
       * Status of the upload action.
       */
      "schema:actionStatus": "ActiveActionStatus" | "CompletedActionStatus" | "FailedActionStatus";
      "schema:result"?: {
        "@type": "CreativeWork";
        /**
         * Reference to the uploaded content.
         */
        "schema:@id": string;
        "schema:identifier"?: {
          "schema:propertyID": string;
          "schema:value": string;
        };
      };
    };
  };
}
