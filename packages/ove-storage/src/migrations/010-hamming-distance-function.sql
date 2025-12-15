-- Hamming Distance Function for Perceptual Hash Similarity Queries
-- Calculates the Hamming distance between two hexadecimal hash strings
-- Epic: Duplicate Detection & Content Registrar

-- Create function to calculate Hamming distance between two hex strings
-- Returns the number of differing bits (0-256 for 256-bit hashes)
CREATE OR REPLACE FUNCTION hamming_distance(hash1 TEXT, hash2 TEXT)
RETURNS INTEGER AS $$
DECLARE
  distance INTEGER := 0;
  i INTEGER;
  char1 CHAR;
  char2 CHAR;
  val1 INTEGER;
  val2 INTEGER;
BEGIN
  -- Validate inputs
  IF hash1 IS NULL OR hash2 IS NULL THEN
    RETURN NULL;
  END IF;
  
  IF length(hash1) != length(hash2) THEN
    RETURN NULL; -- Cannot compare hashes of different lengths
  END IF;
  
  -- Compare each character position
  FOR i IN 1..length(hash1) LOOP
    char1 := substring(hash1, i, 1);
    char2 := substring(hash2, i, 1);
    
    -- Convert hex character to integer (0-15)
    val1 := CASE
      WHEN char1 BETWEEN '0' AND '9' THEN ASCII(char1) - ASCII('0')
      WHEN char1 BETWEEN 'a' AND 'f' THEN ASCII(char1) - ASCII('a') + 10
      WHEN char1 BETWEEN 'A' AND 'F' THEN ASCII(char1) - ASCII('A') + 10
      ELSE NULL
    END;
    
    val2 := CASE
      WHEN char2 BETWEEN '0' AND '9' THEN ASCII(char2) - ASCII('0')
      WHEN char2 BETWEEN 'a' AND 'f' THEN ASCII(char2) - ASCII('a') + 10
      WHEN char2 BETWEEN 'A' AND 'F' THEN ASCII(char2) - ASCII('A') + 10
      ELSE NULL
    END;
    
    -- If either character is invalid, return NULL
    IF val1 IS NULL OR val2 IS NULL THEN
      RETURN NULL;
    END IF;
    
    -- XOR the values and count set bits
    -- This counts the number of differing bits between the two hex characters
    distance := distance + (
      CASE WHEN (val1 & 1) != (val2 & 1) THEN 1 ELSE 0 END +
      CASE WHEN (val1 & 2) != (val2 & 2) THEN 1 ELSE 0 END +
      CASE WHEN (val1 & 4) != (val2 & 4) THEN 1 ELSE 0 END +
      CASE WHEN (val1 & 8) != (val2 & 8) THEN 1 ELSE 0 END
    );
  END LOOP;
  
  RETURN distance;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Add comment for documentation
COMMENT ON FUNCTION hamming_distance(TEXT, TEXT) IS 
  'Calculates Hamming distance (number of differing bits) between two hexadecimal hash strings. Returns NULL for invalid inputs or mismatched lengths.';




