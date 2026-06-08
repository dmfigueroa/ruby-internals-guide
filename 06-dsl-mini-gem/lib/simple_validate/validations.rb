# frozen_string_literal: true

module SimpleValidate
  module Validations
    def self.run(record, field, rules, errors)
      value = record.send(field)

      if rules[:presence] && value.to_s.strip.empty?
        errors << "#{field} can't be blank"
        return
      end

      if (length_opts = rules[:length])
        min = length_opts[:min]
        if min && value.to_s.length < min
          errors << "#{field} is too short (minimum #{min} characters)"
        end
      end

      if (num_opts = rules[:numericality])
        unless value.is_a?(Numeric)
          errors << "#{field} must be a number"
        else
          if num_opts[:min] && value < num_opts[:min]
            errors << "#{field} must be at least #{num_opts[:min]}"
          end
          if num_opts[:max] && value > num_opts[:max]
            errors << "#{field} must be at most #{num_opts[:max]}"
          end
        end
      end
    end
  end
end
